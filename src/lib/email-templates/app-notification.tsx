import { Body, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components";
import type { TemplateEntry } from "./registry";

interface NotificationProps {
  appName?: string;
  message?: string;
}

function AppNotification({ appName = "Your app", message = "An update is available for your app." }: NotificationProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{appName}: {message}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}><Text style={brand}>Builder88</Text></Section>
          <Section style={content}>
            <Heading style={heading}>{appName}</Heading>
            <Text style={text}>{message}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export const template = {
  component: AppNotification,
  subject: "App notification — Builder88",
  displayName: "App notification",
  previewData: { appName: "Builder88", message: "Your app has an update." },
} satisfies TemplateEntry;

const body = { backgroundColor: "#ffffff", fontFamily: "Arial, sans-serif", margin: "0", padding: "32px 12px" };
const container = { maxWidth: "560px", border: "1px solid #e8f4f2", borderRadius: "8px", overflow: "hidden" };
const header = { backgroundColor: "#071a24", padding: "20px 28px" };
const brand = { color: "#38e1c4", fontSize: "22px", fontWeight: "700", margin: "0" };
const content = { padding: "28px" };
const heading = { color: "#071a24", fontSize: "24px", margin: "0 0 16px" };
const text = { color: "#0e3445", fontSize: "16px", lineHeight: "26px", whiteSpace: "pre-wrap" as const };