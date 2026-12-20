import crypto from "crypto";
import fs from "fs";
import type { NotificationChannelId } from "./src/engine/jobTypes.ts";

interface ServiceAccountCreds {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface FcmSendPayload {
  token: string;
  title: string;
  body: string;
  channelId: NotificationChannelId;
  data?: Record<string, string>;
}

export interface FcmSendResult {
  sent: boolean;
  configured: boolean;
  reason?: string;
  messageId?: string;
  httpStatus?: number;
}

let cachedAccessToken: { token: string; expiresAtMs: number; clientEmail: string } | null = null;

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function loadServiceAccountFromEnv(): ServiceAccountCreds | null {
  const inlineJson = process.env.FCM_SERVICE_ACCOUNT_JSON?.trim();
  const filePath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  let raw = "";
  if (inlineJson) {
    raw = inlineJson;
  } else if (filePath && fs.existsSync(filePath)) {
    try {
      raw = fs.readFileSync(filePath, "utf8");
    } catch {
      return null;
    }
  } else {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<ServiceAccountCreds>;
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      return null;
    }
    return {
      project_id: String(parsed.project_id),
      client_email: String(parsed.client_email),
      private_key: String(parsed.private_key).replace(/\\n/g, "\n"),
      token_uri: parsed.token_uri ? String(parsed.token_uri) : "https://oauth2.googleapis.com/token",
    };
  } catch {
    return null;
  }
}

export function getFcmServerStatus(): {
  configured: boolean;
  projectId: string | null;
  source: "env_inline" | "env_file" | "none";
} {
  const creds = loadServiceAccountFromEnv();
  if (!creds) {
    return { configured: false, projectId: null, source: "none" };
  }
  return {
    configured: true,
    projectId: creds.project_id,
    source: process.env.FCM_SERVICE_ACCOUNT_JSON?.trim() ? "env_inline" : "env_file",
  };
}

async function getOAuthAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const nowMs = Date.now();
  if (
    cachedAccessToken &&
    cachedAccessToken.clientEmail === creds.client_email &&
    cachedAccessToken.expiresAtMs - 60_000 > nowMs
  ) {
    return cachedAccessToken.token;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: creds.token_uri || "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsignedJwt);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.private_key));
  const assertion = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch(creds.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`FCM_OAUTH_HTTP_${tokenRes.status}`);
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw new Error("FCM_OAUTH_MISSING_ACCESS_TOKEN");
  }
  cachedAccessToken = {
    token: tokenJson.access_token,
    expiresAtMs: nowMs + Math.max(300, Number(tokenJson.expires_in) || 3600) * 1000,
    clientEmail: creds.client_email,
  };
  return cachedAccessToken.token;
}

/**
 * Sends a single FCM HTTP v1 notification using server-only service account credentials.
 * Never fakes success when credentials are absent.
 */
export async function sendFcmHttpV1(payload: FcmSendPayload): Promise<FcmSendResult> {
  const creds = loadServiceAccountFromEnv();
  if (!creds) {
    return {
      sent: false,
      configured: false,
      reason: "FCM_SERVER_NOT_CONFIGURED",
    };
  }
  if (!payload.token || payload.token.length < 16) {
    return {
      sent: false,
      configured: true,
      reason: "INVALID_FCM_TOKEN",
    };
  }

  try {
    const accessToken = await getOAuthAccessToken(creds);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.project_id)}/messages:send`;

    const cleanData: Record<string, string> = {
      channelId: payload.channelId,
      title: payload.title,
      body: payload.body,
      ...(payload.data || {}),
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: payload.token,
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: cleanData,
          android: {
            priority: payload.channelId === "completed_jobs" || payload.channelId === "errors_and_retries" ? "HIGH" : "NORMAL",
            notification: {
              channel_id: payload.channelId,
            },
          },
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return {
        sent: false,
        configured: true,
        httpStatus: res.status,
        reason: errBody.slice(0, 240) || `FCM_HTTP_${res.status}`,
      };
    }

    const json = (await res.json()) as { name?: string };
    return {
      sent: true,
      configured: true,
      messageId: json.name,
      httpStatus: res.status,
    };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      reason: err instanceof Error ? err.message : "FCM_SEND_ERROR",
    };
  }
}
