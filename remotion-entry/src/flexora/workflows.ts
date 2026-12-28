import { C } from "./theme";
import type { GlyphName } from "./art";

export type BizKind = "restaurant" | "salon" | "retail" | "clinic" | "bank" | "car";

export const BIZ: Record<
  BizKind,
  {
    readonly label: string;
    readonly short: string;
    readonly accent: string;
    readonly icon: GlyphName;
    readonly tags: readonly string[];
  }
> = {
  restaurant: {
    label: "RESTAURANT",
    short: "Restaurant",
    accent: "#FFA06B",
    icon: "store",
    tags: ["In-store dining", "Drive-through", "Online pickup"],
  },
  salon: {
    label: "SALON",
    short: "Salon",
    accent: "#E58BF5",
    icon: "scissors",
    tags: ["Hair", "Nails", "Other services"],
  },
  retail: {
    label: "RETAIL STORE",
    short: "Retail store",
    accent: "#66B6FF",
    icon: "bag",
    tags: ["Customer assistance", "Returns", "Collection"],
  },
  clinic: {
    label: "CLINIC",
    short: "Clinic",
    accent: "#5EEAA8",
    icon: "plus",
    tags: ["Reception", "Consultation", "Laboratory"],
  },
  bank: {
    label: "BANK",
    short: "Bank",
    accent: "#FFCE5C",
    icon: "bank",
    tags: ["Teller", "Account opening", "Customer service"],
  },
  car: {
    label: "CAR SERVICE CENTER",
    short: "Car service center",
    accent: "#93A9C4",
    icon: "wrench",
    tags: ["Service bay", "Inspection", "Pickup & delivery"],
  },
};

export const S1_BIZ_ORDER: readonly BizKind[] = [
  "restaurant",
  "salon",
  "retail",
  "clinic",
  "bank",
  "car",
];

export type Workflow = {
  readonly name: string;
  readonly sub: string;
  readonly icon: GlyphName;
  readonly ticketPrefix: string;
  readonly queue: string;
};

export type S4Biz = {
  readonly kind: BizKind;
  readonly title: string;
  readonly accent: string;
  readonly workflows: readonly Workflow[];
};

export const S4_ITEMS: readonly S4Biz[] = [
  {
    kind: "restaurant",
    title: "Restaurant",
    accent: C.teal,
    workflows: [
      { name: "In-store", sub: "Counters 1–2", icon: "store", ticketPrefix: "A", queue: "Counter" },
      { name: "Drive-through", sub: "Lanes 1–2", icon: "car", ticketPrefix: "D", queue: "Lane" },
      { name: "Online pickup", sub: "Pickup counter", icon: "bag", ticketPrefix: "P", queue: "Pickup" },
    ],
  },
  {
    kind: "salon",
    title: "Salon",
    accent: "#E58BF5",
    workflows: [
      { name: "Hair", sub: "Stylist chairs", icon: "scissors", ticketPrefix: "H", queue: "Chair" },
      { name: "Nails", sub: "Nail stations", icon: "sparkle", ticketPrefix: "N", queue: "Station" },
      { name: "Other services", sub: "Service desk", icon: "user", ticketPrefix: "S", queue: "Desk" },
    ],
  },
  {
    kind: "retail",
    title: "Retail store",
    accent: "#66B6FF",
    workflows: [
      { name: "Customer assistance", sub: "Service desk", icon: "user", ticketPrefix: "R", queue: "Desk" },
      { name: "Returns", sub: "Returns counter", icon: "copy", ticketPrefix: "T", queue: "Counter" },
      { name: "Collection", sub: "Collection point", icon: "bag", ticketPrefix: "C", queue: "Point" },
    ],
  },
  {
    kind: "clinic",
    title: "Clinic",
    accent: "#5EEAA8",
    workflows: [
      { name: "Reception", sub: "Registration", icon: "user", ticketPrefix: "C", queue: "Desk" },
      { name: "Consultation", sub: "Rooms 1–4", icon: "plus", ticketPrefix: "K", queue: "Room" },
      { name: "Laboratory", sub: "Lab counter", icon: "pill", ticketPrefix: "L", queue: "Counter" },
    ],
  },
];

export const MONTAGE: ReadonlyArray<{
  readonly name: string;
  readonly icon: GlyphName;
  readonly accent: string;
  readonly flows: readonly [string, string];
}> = [
  { name: "Bank", icon: "bank", accent: "#FFCE5C", flows: ["Teller", "Account opening"] },
  { name: "Government office", icon: "gov", accent: "#66B6FF", flows: ["Licensing", "Payments"] },
  { name: "Pharmacy", icon: "pill", accent: "#5EEAA8", flows: ["Prescription pickup", "Consultation"] },
  { name: "Car service center", icon: "wrench", accent: "#93A9C4", flows: ["Service bay", "Pickup & delivery"] },
  { name: "School", icon: "school", accent: "#E58BF5", flows: ["Admissions", "Parent enquiries"] },
  { name: "Telecom shop", icon: "phone", accent: "#FFA06B", flows: ["New plan", "Support"] },
];

export type S5Workflow = {
  readonly name: string;
  readonly icon: GlyphName;
  readonly accent: string;
  readonly accentDark: string;
  readonly queues: readonly [
    { readonly name: string; readonly now: string; readonly waiting: readonly string[] },
    { readonly name: string; readonly now: string; readonly waiting: readonly string[] },
  ];
  readonly qrSeeds: readonly [string, string];
};

export const S5_WORKFLOWS: readonly S5Workflow[] = [
  {
    name: "In-store",
    icon: "store",
    accent: "#19D3C5",
    accentDark: "#0E9F97",
    queues: [
      { name: "Counter 1", now: "A-098", waiting: ["A-101", "A-102", "A-103"] },
      { name: "Counter 2", now: "A-087", waiting: ["A-091", "A-094"] },
    ],
    qrSeeds: ["flexora-inst-1", "flexora-inst-2"],
  },
  {
    name: "Drive-through",
    icon: "car",
    accent: "#5AA9FF",
    accentDark: "#2F7FD6",
    queues: [
      { name: "Lane 1", now: "D-012", waiting: ["D-014", "D-015", "D-016"] },
      { name: "Lane 2", now: "D-008", waiting: ["D-010", "D-011"] },
    ],
    qrSeeds: ["flexora-drive-1", "flexora-drive-2"],
  },
  {
    name: "Online Pickup",
    icon: "bag",
    accent: "#FFB454",
    accentDark: "#D98A2B",
    queues: [
      { name: "Pickup 1", now: "P-031", waiting: ["P-033", "P-034", "P-035"] },
      { name: "Pickup 2", now: "P-022", waiting: ["P-026", "P-028"] },
    ],
    qrSeeds: ["flexora-pickup-1", "flexora-pickup-2"],
  },
];
