import { Wand2, LayoutDashboard, Rocket, Palette, MessagesSquare, Plug, Workflow, BarChart3, LayoutTemplate, type LucideIcon } from "lucide-react";

export const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Wand2, title: "Build at the speed of thought", text: "Type your idea in plain language and watch the interface, data and logic come together in real time." },
  { icon: LayoutDashboard, title: "A built-in dashboard", text: "Invite teammates, track activity, control access, go public or private and add a custom domain." },
  { icon: Rocket, title: "One-click publishing", text: "No deploy steps or pipelines. Your app gets a shareable link the moment you hit Publish." },
  { icon: Palette, title: "Design it your way", text: "Shape colors, fonts and layouts, or drop in a reference image and let the AI match the vibe." },
  { icon: MessagesSquare, title: "Build & Discuss chat modes", text: "Build mode applies changes. Discuss mode brainstorms and refines ideas before touching anything." },
  { icon: Plug, title: "One-click integrations", text: "Connect Google Workspace, Slack, Notion and more without wrangling APIs or credentials." },
  { icon: Workflow, title: "Background automations", text: "Schedule tasks or trigger actions when data changes. Your app becomes a living workflow." },
  { icon: BarChart3, title: "Analytics with AI insights", text: "See views and visitors, then get AI suggestions on how to grow and improve your app." },
  { icon: LayoutTemplate, title: "Community templates", text: "Jumpstart from ready-made apps, remix them, and publish or sell your own templates." },
];
