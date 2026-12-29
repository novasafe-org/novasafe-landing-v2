import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";

import { appConfig, buildLoginEmbedUrl } from "@/config";
import { Logo } from "@/components/landing/Logo";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type SignInOptions = {
  next?: string;
  ref?: string;
};

type SignInContextValue = {
  open: boolean;
  openSignIn: (options?: SignInOptions) => void;
  closeSignIn: () => void;
};

const SignInContext = createContext<SignInContextValue | null>(null);

function allowedRedirect(url: string): boolean {
  try {
    const candidate = new URL(url);
    const allowed = [appConfig.urls.app, appConfig.urls.auth, appConfig.urls.landing].map(
      (value) => new URL(value).origin,
    );
    return allowed.includes(candidate.origin);
  } catch {
    return false;
  }
}

export function SignInProvider({ children }: { children: ReactNode }) {
  const [params, setParams] = useSearchParams();
  const open = params.get("signin") === "1";
  const next = params.get("next") ?? undefined;
  const ref = params.get("ref") ?? undefined;
  const [embedSrc, setEmbedSrc] = useState<string | null>(null);
  const [openingApp, setOpeningApp] = useState(false);

  const openSignIn = useCallback(
    (options?: SignInOptions) => {
      const nextParams = new URLSearchParams(params);
      nextParams.set("signin", "1");
      if (options?.next) nextParams.set("next", options.next);
      else nextParams.delete("next");
      if (options?.ref) nextParams.set("ref", options.ref);
      else nextParams.delete("ref");
      setParams(nextParams, { replace: true });
    },
    [params, setParams],
  );

  const closeSignIn = useCallback(() => {
    const nextParams = new URLSearchParams(params);
    nextParams.delete("signin");
    nextParams.delete("next");
    nextParams.delete("ref");
    setParams(nextParams, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    if (!open) {
      setEmbedSrc(null);
      setOpeningApp(false);
      return;
    }
    setEmbedSrc(buildLoginEmbedUrl({ next, ref }));
  }, [open, next, ref]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== new URL(appConfig.urls.auth).origin) return;
      const data = event.data as { type?: string; url?: string } | null;
      if (!data || data.type !== "novasafe-login-redirect" || typeof data.url !== "string") return;
      if (!allowedRedirect(data.url)) return;
      setOpeningApp(true);
      window.location.assign(data.url);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const value = useMemo(
    () => ({ open, openSignIn, closeSignIn }),
    [open, openSignIn, closeSignIn],
  );

  return (
    <SignInContext.Provider value={value}>
      {children}
      <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? openSignIn({ next, ref }) : closeSignIn())}>
        <DialogContent className="max-h-[90vh] w-[min(100%-1.5rem,560px)] max-w-[560px] overflow-hidden border-border bg-background p-0 sm:rounded-2xl">
          <DialogHeader className="sr-only">
            <DialogTitle>Sign in</DialogTitle>
            <DialogDescription>Sign in to NovaSafe with your existing account.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center px-5 pb-1 pt-4 pr-12">
            <Logo />
          </div>
          {openingApp ? (
            <div className="flex h-[min(78vh,640px)] flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
              <span>Opening your vault…</span>
            </div>
          ) : embedSrc ? (
            <iframe
              title="Sign in to NovaSafe"
              src={embedSrc}
              className="h-[min(78vh,640px)] w-full border-0 bg-background"
              allow="publickey-credentials-get *"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </SignInContext.Provider>
  );
}

const staticSignIn: SignInContextValue = {
  open: false,
  openSignIn: () => {},
  closeSignIn: () => {},
};

export function useSignIn() {
  return useContext(SignInContext) ?? staticSignIn;
}
