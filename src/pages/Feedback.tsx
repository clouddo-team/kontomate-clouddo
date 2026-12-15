import { Bug, ExternalLink, MessageSquareHeart, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Page, Panel } from "@/components/finance/ui";
import { ActionRow } from "@/components/ActionRow";
import { ISSUES_URL, WEBSITE_URL, feedbackUrl } from "@/lib/app";
import { t } from "@/i18n";

/**
 * Feedback: KontoMate has no server of its own, so feedback goes out through the website's form (filled in with
 * the app version and OS, nothing else) or a GitHub issue. Both open in the browser; nothing is sent from here.
 */
const Feedback = () => (
  <Page title={t("feedback.title")} subtitle={t("feedback.subtitle")}>
    <Panel title={t("feedback.formTitle")} description={t("feedback.localText")}>
      <ul className="divide-y divide-border">
        <ActionRow title={t("feedback.openForm")} text={t("feedback.openFormText")}>
          <Button asChild>
            <a href={feedbackUrl()} target="_blank" rel="noreferrer"><MessageSquareHeart /> {t("feedback.openForm")} <ExternalLink className="opacity-70" /></a>
          </Button>
        </ActionRow>
        <ActionRow title={t("feedback.github")} text={t("feedback.githubText")}>
          <Button asChild variant="outline">
            <a href={ISSUES_URL} target="_blank" rel="noreferrer"><Bug /> {t("feedback.githubButton")} <ExternalLink className="opacity-70" /></a>
          </Button>
        </ActionRow>
        <ActionRow title={t("feedback.community")} text={t("feedback.communityText")}>
          <Button asChild variant="outline">
            <a href={`${WEBSITE_URL}/#community`} target="_blank" rel="noreferrer"><Users /> {t("feedback.communityButton")} <ExternalLink className="opacity-70" /></a>
          </Button>
        </ActionRow>
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">{t("feedback.shotHint")}</p>
    </Panel>
  </Page>
);

export default Feedback;
