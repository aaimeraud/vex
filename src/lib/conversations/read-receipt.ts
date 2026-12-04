// "Lu" shows under the viewer's last message once the other participant's
// last read reaches it. Computed from the read rows, never stored.

type ReceiptMessage = { id: string; createdAt: string; mine: boolean };

/** The id of the message to mark "Lu", or null. */
export function readReceiptFor(
  messages: readonly ReceiptMessage[],
  othersLastReadAt: string | null,
): string | null {
  if (othersLastReadAt === null) return null;
  const lastMine = messages.findLast((message) => message.mine);
  if (lastMine === undefined) return null;
  return Date.parse(othersLastReadAt) >= Date.parse(lastMine.createdAt) ? lastMine.id : null;
}
