import { Capacitor } from "@capacitor/core";
import { SocialLogin } from "@capgo/capacitor-social-login";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type UserCredential,
} from "firebase/auth";
import { doc, getDocFromServer, getFirestore } from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: "select_account",
});

export type GoogleAuthStep = "native_init" | "native_login" | "firebase_credential" | "web_popup";

export interface AuthErrorDetails {
  step: GoogleAuthStep | "unknown";
  code: string;
  message: string;
}

class TaggedAuthError extends Error {
  step: GoogleAuthStep;
  code: string;

  constructor(step: GoogleAuthStep, original: unknown) {
    const rawMsg =
      original instanceof Error
        ? original.message
        : original && typeof original === "object" && "message" in original
          ? String((original as { message?: unknown }).message || "")
          : String(original || "Unknown authentication error");
    const rawCode =
      original && typeof original === "object" && "code" in original && (original as { code?: unknown }).code != null
        ? String((original as { code?: unknown }).code)
        : "";
    const statusMatch = rawMsg.match(/\b(12500|12501|12502|28444|DEVELOPER_ERROR|10|16|7|8)\b/);
    super(rawMsg);
    this.name = "TaggedAuthError";
    this.step = step;
    this.code = rawCode || (statusMatch ? statusMatch[1] : "");
  }
}

export function extractAuthErrorDetails(err: unknown): AuthErrorDetails {
  if (err instanceof TaggedAuthError) {
    return {
      step: err.step,
      code: err.code || "UNKNOWN",
      message: (err.message || "").slice(0, 320),
    };
  }
  const rawCode =
    err && typeof err === "object" && "code" in err && (err as { code?: unknown }).code != null
      ? String((err as { code?: unknown }).code)
      : "";
  const rawMsg =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && "message" in err
        ? String((err as { message?: unknown }).message || "")
        : String(err || "");
  const statusMatch = rawMsg.match(/\b(12500|12501|12502|28444|DEVELOPER_ERROR|10|16|7|8)\b/);
  return {
    step: "unknown",
    code: rawCode || (statusMatch ? statusMatch[1] : "UNKNOWN"),
    message: rawMsg.slice(0, 320),
  };
}

let nativeSocialLoginInitPromise: Promise<void> | null = null;

async function ensureNativeGoogleLoginInitialized(): Promise<void> {
  if (!nativeSocialLoginInitPromise) {
    const webClientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || "";
    if (!webClientId) {
      throw new TaggedAuthError("native_init", {
        code: "NATIVE_MISSING_WEB_CLIENT_ID",
        message: "oAuthClientId (Web Client ID) is missing in firebase-applet-config.json",
      });
    }
    nativeSocialLoginInitPromise = SocialLogin.initialize({
      google: {
        webClientId,
        mode: "online",
      },
    }).catch((err) => {
      nativeSocialLoginInitPromise = null;
      throw new TaggedAuthError("native_init", err);
    });
  }
  await nativeSocialLoginInitPromise;
}

export async function signInWithGoogleUnified(): Promise<UserCredential> {
  if (!Capacitor.isNativePlatform()) {
    try {
      return await signInWithPopup(auth, googleProvider);
    } catch (err) {
      await auth.authStateReady().catch(() => {});
      if (auth.currentUser) {
        return {
          user: auth.currentUser,
          providerId: "google.com",
          operationType: "signIn",
        } as UserCredential;
      }
      throw new TaggedAuthError("web_popup", err);
    }
  }

  await ensureNativeGoogleLoginInitialized();

  let response;
  try {
    response = await SocialLogin.login({
      provider: "google",
      options: {
        // Canonical scopes matching GoogleProvider.java defaults (avoids mismatched scope requests)
        scopes: [
          "https://www.googleapis.com/auth/userinfo.email",
          "https://www.googleapis.com/auth/userinfo.profile",
          "openid",
        ],
        style: "standard",
        filterByAuthorizedAccounts: false,
        forcePrompt: true,
      },
    });
  } catch (loginErr) {
    throw new TaggedAuthError("native_login", loginErr);
  }

  if (response.result.responseType !== "online" || !response.result.idToken) {
    const hasIdToken =
      response.result.responseType === "online" && Boolean(response.result.idToken);
    throw new TaggedAuthError("native_login", {
      code: "NATIVE_GOOGLE_NO_ID_TOKEN",
      message: `responseType=${String(response.result.responseType)} hasIdToken=${hasIdToken}`,
    });
  }

  const credential = GoogleAuthProvider.credential(
    response.result.idToken,
    response.result.accessToken?.token || undefined
  );
  try {
    return await signInWithCredential(auth, credential);
  } catch (credErr) {
    const errCode =
      credErr && typeof credErr === "object" && "code" in credErr
        ? String((credErr as { code?: unknown }).code || "")
        : "";
    if (errCode === "auth/invalid-credential" && response.result.accessToken?.token) {
      try {
        return await signInWithCredential(
          auth,
          GoogleAuthProvider.credential(response.result.idToken)
        );
      } catch (retryErr) {
        throw new TaggedAuthError("firebase_credential", retryErr);
      }
    }
    throw new TaggedAuthError("firebase_credential", credErr);
  }
}

export async function signOutUnified(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNativeGoogleLoginInitialized();
      await SocialLogin.logout({ provider: "google" });
    } catch {
      // Ignore native logout errors when already cleared
    }
  }
  await signOut(auth);
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
    // Permission errors on unauthenticated /test/connection check are expected when rules lock down access.
  }
}

void testConnection();
