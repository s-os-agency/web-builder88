import { Wand2, LayoutDashboard, Rocket, Palette, MessagesSquare, Plug, Workflow, BarChart3, LayoutTemplate, Target, Puzzle, Upload, type LucideIcon } from "lucide-react";

export const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Wand2, title: "Build at the speed of thought", text: "Type your idea in plain language and watch the interface, data and logic come together in real time." },
  { icon: LayoutDashboard, title: "A built-in dashboard", text: "Invite teammates, track activity, control access, go public or private and add a custom domain." },
  { icon: Rocket, title: "One-click publishing", text: "No deploy steps or pipelines. Your app gets a shareable link the moment you hit Publish." },
  { icon: Palette, title: "Design it your way", text: "Shape colors, fonts and layouts, or drop in a reference image and let the AI match the vibe." },
  { icon: MessagesSquare, title: "Build & Discuss chat modes", text: "Build mode applies changes. Discuss mode brainstorms and refines ideas before touching anything." },
  { icon: Target, title: "Goals & slash commands", text: "Type /goal and Build88 plans a bigger feature and builds it step by step. /fix, /plan, /undo and more are one keystroke away." },
  { icon: Puzzle, title: "Skills & plugins", text: "Switch on cloud data, uploads, charts, maps and more, and teach the AI your standards with reusable skills you can share." },
  { icon: Plug, title: "Real integrations", text: "Connect your own Slack, Google Sheets, Gmail and Calendar in one click — no API keys — and your app uses them for real." },
  { icon: Upload, title: "Uploads that just work", text: "Attach screenshots and files in the chat, and let your app's users upload images and documents to secure cloud storage." },
  { icon: Workflow, title: "Background automations", text: "Run actions when your app sends an event, when new data arrives, or every hour, day or week." },
  { icon: BarChart3, title: "Analytics with AI insights", text: "See views and visitors, then get AI suggestions on how to grow and improve your app." },
  { icon: LayoutTemplate, title: "Community templates", text: "Jumpstart from ready-made apps, remix them, and publish or sell your own templates." },
];
