import { feedReply, feedReplyInput } from "./dialogueLogic.ts";
import { usePetReplyStore } from "./petReplyStore.ts";

/**
 * The pet answers a successful feed. The three places that feed it (the floating
 * pet, the dashboard card, the pet page) call this instead of raising a toast.
 * Returns the text, for the screen-reader live region.
 */
export function announceFeedReply(args: Parameters<typeof feedReplyInput>[0]): string {
  const reply = feedReply(feedReplyInput(args));
  usePetReplyStore.getState().setReply(reply);
  return reply.text;
}
