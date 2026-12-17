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

let nativeSocialLoginInitPromise: Promise<void> | null = null;

async function ensureNativeGoogleLoginInitialized(): Promise<void> {
  if (!nativeSocialLoginInitPromise) {
    const webClientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || "";
    if (!webClientId) {
      throw new Error("NATIVE_MISSING_WEB_CLIENT_ID");
    }
    nativeSocialLoginInitPromise = SocialLogin.initialize({
      google: {
        webClientId,
        mode: "online",
      },
    }).catch((err) => {
      nativeSocialLoginInitPromise = null;
      throw err;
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
      throw err;
    }
  }

  await ensureNativeGoogleLoginInitialized();
  const response = await SocialLogin.login({
    provider: "google",
    options: {
      scopes: ["email", "profile"],
      style: "standard",
    },
  });

  if (response.result.responseType !== "online" || !response.result.idToken) {
    throw new Error("NATIVE_GOOGLE_NO_ID_TOKEN");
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
      return signInWithCredential(auth, GoogleAuthProvider.credential(response.result.idToken));
    }
    throw credErr;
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
