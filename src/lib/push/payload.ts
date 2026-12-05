import { previewOf } from "@/lib/conversations/preview";
import { fr } from "@/lib/typography";

// What a notification says, as a Declarative Web Push message: Safari shows
// it by itself from this JSON, even without the service worker; other
// browsers hand the same JSON to public/sw.js, which shows it the same way.
// See content/docs/notifications.mdx.

/** The magic number that opts a push message into declarative parsing. */
export const DECLARATIVE_WEB_PUSH = 8030;

export const NEW_CONVERSATION_TITLE = fr("Nouvelle conversation");
// A message made only of an empty code block has no text to preview.
const EMPTY_PREVIEW = fr("Nouveau message");

export type PushMessage = {
  web_push: typeof DECLARATIVE_WEB_PUSH;
  notification: {
    title: string;
    body: string;
    /** Absolute: the notification opens it, outside any page. */
    navigate: string;
    /** A newer notification with the same tag replaces the older one. */
    tag: string;
    lang: "fr";
    dir: "ltr";
    silent: false;
    /** The conversations to answer, for the icon's badge. A string, as WebKit's example writes it. */
    app_badge: string;
  };
};

export type NewMessage = {
  origin: string;
  conversationId: string;
  title: string;
  body: string;
  newConversation: boolean;
  badge: number;
};

/** The notification of a message from the user. */
export function messageNotification(message: NewMessage): PushMessage {
  return pushMessage({
    title: message.newConversation ? NEW_CONVERSATION_TITLE : message.title,
    body: previewOf(message.body) || EMPTY_PREVIEW,
    navigate: new URL(`/admin/c/${message.conversationId}`, message.origin).href,
    // One notification per conversation: the newest message replaces it.
    tag: message.conversationId,
    badge: message.badge,
  });
}

/** The test notification from the settings. */
export function testNotification(origin: string, badge: number): PushMessage {
  return pushMessage({
    title: "Vex",
    body: fr("Les notifications arrivent bien sur cet appareil."),
    navigate: new URL("/admin", origin).href,
    tag: "test",
    badge,
  });
}

function pushMessage({
  title,
  body,
  navigate,
  tag,
  badge,
}: {
  title: string;
  body: string;
  navigate: string;
  tag: string;
  badge: number;
}): PushMessage {
  return {
    web_push: DECLARATIVE_WEB_PUSH,
    notification: { title, body, navigate, tag, lang: "fr", dir: "ltr", silent: false, app_badge: String(badge) },
  };
}
