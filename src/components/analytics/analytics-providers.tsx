import Script from "next/script";

import {
  resolveAnalyticsConfig,
  type AnalyticsEnv,
} from "@/lib/analytics-config";

type AnalyticsProvidersProps = {
  env?: AnalyticsEnv | undefined;
};

export function AnalyticsProviders({ env }: AnalyticsProvidersProps = {}) {
  const {
    analyticsConfig: {
      gaMeasurementId,
      googleAdsConversionId,
      googleTagManagerId,
      metaPixelId,
    },
    shouldLoadDirectGoogleTag,
    shouldLoadDirectMetaPixel,
  } = env ? resolveAnalyticsConfig(env) : resolveAnalyticsConfig();

  return (
    <>
      {googleTagManagerId ? (
        <Script id="buzz-google-tag-manager" strategy="lazyOnload">
          {`
            window.dataLayer = window.dataLayer || [];
            (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
            new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
            j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
            'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
            })(window,document,'script','dataLayer','${googleTagManagerId}');
          `}
        </Script>
      ) : null}

      {shouldLoadDirectGoogleTag ? (
        <>
          <Script id="buzz-google-tag-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
              window.gtag('js', new Date());
              ${
                gaMeasurementId
                  ? `window.gtag('config', '${gaMeasurementId}', { send_page_view: true });`
                  : ""
              }
              ${
                googleAdsConversionId
                  ? `window.gtag('config', '${googleAdsConversionId}');`
                  : ""
              }
            `}
          </Script>
          <Script
            id="buzz-google-tag-js"
            src={`https://www.googletagmanager.com/gtag/js?id=${
              gaMeasurementId ?? googleAdsConversionId
            }`}
            strategy="lazyOnload"
          />
        </>
      ) : null}

      {shouldLoadDirectMetaPixel ? (
        <Script id="buzz-meta-pixel" strategy="lazyOnload">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${metaPixelId}');
            fbq('track', 'PageView');
          `}
        </Script>
      ) : null}
    </>
  );
}

export function AnalyticsNoScript({ env }: AnalyticsProvidersProps = {}) {
  const {
    analyticsConfig: { googleTagManagerId, metaPixelId },
    shouldLoadDirectMetaPixel,
  } = env ? resolveAnalyticsConfig(env) : resolveAnalyticsConfig();

  return (
    <>
      {googleTagManagerId ? (
        <noscript>
          <iframe
            height="0"
            src={`https://www.googletagmanager.com/ns.html?id=${googleTagManagerId}`}
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
            width="0"
          />
        </noscript>
      ) : null}
      {shouldLoadDirectMetaPixel ? (
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            height="1"
            src={`https://www.facebook.com/tr?id=${metaPixelId}&ev=PageView&noscript=1`}
            style={{ display: "none" }}
            width="1"
          />
        </noscript>
      ) : null}
    </>
  );
}
