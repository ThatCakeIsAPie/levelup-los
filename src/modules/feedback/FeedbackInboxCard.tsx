import { MessageSquareText } from "lucide-react";
import { ActionRow, SectionCard, ToneChip } from "@/components/brand";
import { useCurrentUser, useFeedbackReports } from "@/data";

/**
 * Settings card linking to `/settings/feedback`:
 * - App admins see "Feedback inbox" (with a count of threads waiting on a reply).
 * - Everyone else sees "My feedback" to view outcomes and reply in their threads.
 */
export function FeedbackInboxCard() {
  const admin = !!useCurrentUser().admin;
  const { reports } = useFeedbackReports(true);
  const needsReply = admin ? reports.filter((r) => r.needsAdminReply).length : 0;

  return (
    <SectionCard title="Feedback">
      <ActionRow
        icon={MessageSquareText}
        iconTone="info"
        title={admin ? "Feedback inbox" : "My feedback"}
        meta={
          admin
            ? "Read, reply and decide on feedback people sent"
            : "See your feedback, outcomes and replies"
        }
        action={
          needsReply > 0 ? <ToneChip tone="warn">{needsReply} needs reply</ToneChip> : undefined
        }
        link={{ to: "/settings/feedback" }}
      />
    </SectionCard>
  );
}
