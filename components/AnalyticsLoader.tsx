"use client";

// The owner's analytics tags, mounted once in the rendered body (app/layout.tsx).
// Renders nothing: on a production build only, a useEffect reads
// lib/site-config.json's analyticsTags and appends each configured tag's
// script to document.head. Every vendor bootstrap below is ordinary code,
// never script text, so the CSP manifest's inline-script hashes stay the
// page's own. The tag hosts (www.googletagmanager.com, google-analytics.com,
// *.analytics.google.com) are allowed in the production CSP by worker.mjs's
// measurement host lists and scripts/csp-script-hosts.mjs.
import { useEffect } from "react";
import { siteConfig, type AnalyticsTags } from "@/lib/site-config";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

// Every address this file may load. The QA self-containment gate sanctions
// exactly these prefixes (scripts/csp-script-hosts.mjs); Plausible's src is
// read from the config, never written here.
const GTAG_JS_HOST = "https://www.googletagmanager.com/gtag/js";
const GTM_JS_HOST = "https://www.googletagmanager.com/gtm.js";
const CLARITY_HOST = "https://www.clarity.ms/tag/";
const CF_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

export default function AnalyticsLoader() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags as AnalyticsTags | undefined;
    if (!tags) return;

    const head = document.head;
    const appended = new Set<string>();

    // One script element per tag; a duplicate (effect replay, fast
    // navigation) never appends the same src twice.
    const addScript = (src: string, attrs: Record<string, string> = {}) => {
      if (appended.has(src) || head.querySelector(`script[src="${src}"]`)) return;
      appended.add(src);
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
      head.appendChild(script);
    };

    const ga4 = typeof tags.ga4 === "string" ? tags.ga4.trim() : "";
    if (ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () {
        window.dataLayer?.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", ga4);
      addScript(`${GTAG_JS_HOST}?id=${encodeURIComponent(ga4)}`);
    }

    const gtm = typeof tags.gtm === "string" ? tags.gtm.trim() : "";
    if (gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`${GTM_JS_HOST}?id=${encodeURIComponent(gtm)}`);
    }

    const clarity = typeof tags.clarity === "string" ? tags.clarity.trim() : "";
    if (clarity) {
      window.clarity = window.clarity || function clarity(...args: unknown[]) {
        (window.clarity!.q = window.clarity!.q || []).push(args);
      };
      addScript(`${CLARITY_HOST}${encodeURIComponent(clarity)}`);
    }

    const cloudflare = typeof tags.cloudflare === "string" ? tags.cloudflare.trim() : "";
    if (cloudflare) {
      addScript(CF_BEACON_SRC, { "data-cf-beacon": JSON.stringify({ token: cloudflare }) });
    }

    const plausible = tags.plausible;
    const plausibleSrc = typeof plausible?.src === "string" ? plausible.src.trim() : "";
    if (plausibleSrc) {
      try {
        if (new URL(plausibleSrc).protocol === "https:") {
          const domain = typeof plausible?.domain === "string" ? plausible.domain : "";
          addScript(plausibleSrc, domain ? { "data-domain": domain } : {});
        }
      } catch {
        // An invalid Plausible address is skipped, never fatal.
      }
    }
  }, []);

  return null;
}
