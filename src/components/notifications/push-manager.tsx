"use client";

import { useEffect, useRef } from "react";

/**
 * Registra o Service Worker e dispara notificações do sistema operacional
 * (computador e celular) quando uma nova notificação chega no sino.
 *
 * A Notification API funciona no Electron (computador) e no Chrome Android
 * (celular). Pedimos permissão na primeira visita autenticada.
 */
export function PushManager() {
  const registered = useRef(false);

  useEffect(() => {
    if (registered.current) return;
    registered.current = true;

    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("Notification" in window)) return;

    // Registra o service worker (exibe notificações mesmo em background).
    navigator.serviceWorker
      .register("/sw.js")
      .catch(() => {
        // SW indisponível — o app segue funcionando sem push do SO.
      });

    // Pede permissão de notificação na primeira visita autenticada.
    if (Notification.permission === "default") {
      Notification.requestPermission().catch(() => undefined);
    }
  }, []);

  return null;
}

/** Dispara uma notificação nativa do SO (computador/celular). */
export async function showSystemNotification(
  title: string,
  body: string,
  url = "/notifications"
): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const options: NotificationOptions = {
    body,
    icon: "/icons/icon.png",
    badge: "/icons/icon.png",
    tag: `leadforge-${Date.now()}`,
    requireInteraction: true,
    data: { url },
  };

  // Preferência: via Service Worker (funciona em background/celular).
  if ("serviceWorker" in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      if (registration?.active) {
        registration.active.postMessage({ type: "SHOW_NOTIFICATION", title, body, url });
        return;
      }
      if (registration) {
        await registration.showNotification(title, options);
        return;
      }
    } catch {
      // fallback para a notificação direta abaixo
    }
  }

  // Fallback: Notification direta (funciona no Electron e no browser).
  try {
    new Notification(title, options);
  } catch {
    // silencioso — notificação do SO é um extra, nunca quebra o app
  }
}
