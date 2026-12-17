import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./PartnerContentPopup.scss";

const POPUP_FRAME_STYLES = `
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: #1B2333;
    font-family: Roboto, "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
    font-size: 15.5px;
    line-height: 1.6;
  }
  p {
    margin: 0 0 14px;
    text-align: justify;
    text-justify: inter-word;
    overflow-wrap: break-word;
  }
  p:last-child { margin-bottom: 0; }
  h1, h2, h3, h4 {
    margin: 22px 0 10px;
    font-weight: 700;
    font-size: 17px;
    line-height: 1.4;
  }
  h1:first-child, h2:first-child, h3:first-child, h4:first-child { margin-top: 0; }
  a { color: #1F3A6E; }
  img { max-width: 100%; height: auto; }
`;

export const buildPopupSrcdoc = (htmlContent: string) => {
  const styleTag = `<style>${POPUP_FRAME_STYLES}</style>`;
  const html = htmlContent || "";

  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${styleTag}</head>`);
  }

  if (/<body[^>]*>/i.test(html)) {
    return html.replace(/<body[^>]*>/i, (match) => `${match}${styleTag}`);
  }

  return `<!DOCTYPE html><html><head>${styleTag}</head><body>${html}</body></html>`;
};

export interface PartnerContentPopupProps {
  open: boolean;
  logoSrc: string;
  logoAlt: string;
  dialogLabel: string;
  htmlContent: string;
  onClose: () => void;
}

const PartnerContentPopup = ({
  open,
  logoSrc,
  logoAlt,
  dialogLabel,
  htmlContent,
  onClose,
}: PartnerContentPopupProps) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [iframeHeight, setIframeHeight] = useState("0px");
  const srcdoc = useMemo(() => buildPopupSrcdoc(htmlContent), [htmlContent]);

  const updateIframeHeight = useCallback(() => {
    const frame = iframeRef.current;
    const doc = frame?.contentDocument;
    if (!frame || !doc) return;

    const nextHeight = Math.max(
      doc.documentElement?.scrollHeight || 0,
      doc.body?.scrollHeight || 0
    );

    if (nextHeight > 0) {
      setIframeHeight(`${nextHeight}px`);
    }
  }, []);

  const handleFrameLoad = useCallback(() => {
    updateIframeHeight();

    if (resizeObserverRef.current) {
      resizeObserverRef.current.disconnect();
      resizeObserverRef.current = null;
    }

    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;

    // Keyboard focus can move inside the framed document; Escape must still close the popup.
    doc.addEventListener("keydown", (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    });

    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      updateIframeHeight();
    });

    if (doc.documentElement) observer.observe(doc.documentElement);
    if (doc.body) observer.observe(doc.body);
    resizeObserverRef.current = observer;
  }, [updateIframeHeight]);

  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
        resizeObserverRef.current = null;
      }
      previouslyFocusedRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setIframeHeight("0px");
    }
  }, [open, srcdoc]);

  if (!open) return null;

  return (
    <div
      className="partner-popup-overlay"
      data-testid="partner-content-popup-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCloseRef.current();
        }
      }}
    >
      <div
        className="partner-popup-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={dialogLabel}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeButtonRef}
          type="button"
          className="partner-popup-close"
          aria-label="Close popup"
          onClick={() => onCloseRef.current()}
        >
          &times;
        </button>

        {logoSrc && (
          <div className="partner-popup-logo" style={{ textAlign: "center" }}>
            <img src={logoSrc} alt={logoAlt} />
          </div>
        )}

        <div
          className="partner-popup-body"
          style={{
            overflowY: "scroll",
            overflowX: "hidden",
            overscrollBehavior: "contain",
            scrollbarGutter: "stable both-edges",
          }}
        >
          <iframe
            ref={iframeRef}
            title={dialogLabel}
            srcDoc={srcdoc}
            onLoad={handleFrameLoad}
            style={{
              width: "100%",
              height: iframeHeight,
              border: "0",
              display: "block",
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default PartnerContentPopup;
