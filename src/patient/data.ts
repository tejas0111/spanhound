export interface Book {
  id: string;
  title: string;
  author: string;
  price: number;
  stock: number;
  description: string;
}

/** A small bookstore catalogue. Descriptions are deliberately verbose: real APIs do this. */
export const BOOKS: Book[] = [
  {
    id: "bk-001",
    title: "The Pragmatic Programmer",
    author: "Andrew Hunt, David Thomas",
    price: 42,
    stock: 6,
    description:
      "A timeless guide to the craft of software development. Covers DRY, orthogonality, tracer bullets, prototyping, domain languages, estimating, and how to keep your knowledge portfolio sharp. The 20th anniversary edition adds fresh anecdotes and a new chapter on the pragmatic approach for modern stacks. Recommended for engineers who want durable habits rather than framework trivia.",
  },
  {
    id: "bk-002",
    title: "Designing Data-Intensive Applications",
    author: "Martin Kleppmann",
    price: 55,
    stock: 3,
    description:
      "The definitive tour of the ideas behind reliable, scalable and maintainable systems. Part one covers storage engines, indexes and encoding. Part two covers replication, partitioning and transactions. Part three covers batch and stream processing. Each chapter ends with references to primary sources, which makes it as useful as a research map as it is as a textbook.",
  },
  {
    id: "bk-003",
    title: "Dune",
    author: "Frank Herbert",
    price: 9,
    stock: 12,
    description:
      "On the desert planet Arrakis, Paul Atreides becomes entangled in a struggle over the spice melange, the most valuable substance in the galaxy. Politics, ecology, religion and prophecy collide across a world whose survival depends on water discipline. The first novel stands alone; the sequels grow stranger and more philosophical.",
  },
  {
    id: "bk-004",
    title: "Project Hail Mary",
    author: "Andy Weir",
    price: 18,
    stock: 9,
    description:
      "A lone astronaut wakes with amnesia on a ship far from Earth and has to reconstruct why he is there. Hard-science problem solving, a genuinely funny narrator, and one of the best friendships in modern science fiction. The audiobook is also widely praised for its production.",
  },
  {
    id: "bk-005",
    title: "The Mythical Man-Month",
    author: "Frederick P. Brooks Jr.",
    price: 32,
    stock: 2,
    description:
      "The classic essay collection on software project management. Brooks explains why adding people to a late project makes it later, why conceptual integrity matters more than org charts, and what second-system effects do to teams. The anniversary edition includes chapters reflecting on what aged well and what did not.",
  },
  {
    id: "bk-006",
    title: "Piranesi",
    author: "Susanna Clarke",
    price: 14,
    stock: 7,
    description:
      "A gentle narrator lives in a vast house with infinite halls, tidal lower rooms, and statues he catalogues carefully. His journal is the whole world until another person appears. Beautiful, eerie, and short enough to read in two sittings; best approached without spoilers.",
  },
  {
    id: "bk-007",
    title: "Working in Public",
    author: "Nadia Eghbal",
    price: 24,
    stock: 4,
    description:
      "An analysis of open-source software production: who maintains it, how attention flows, and why the mental model of 'community' hides the real structure of a few maintainers serving many users. Useful for anyone running a project or funding one.",
  },
  {
    id: "bk-008",
    title: "The Left Hand of Darkness",
    author: "Ursula K. Le Guin",
    price: 12,
    stock: 5,
    description:
      "An envoy from a galactic federation visits Gethen, a world where people cycle through both sexes, and discovers that his assumptions about politics and trust were provincial. Slow, humane, and quietly radical; the 50th anniversary edition includes a new introduction.",
  },
];

export interface OrderLine {
  bookId: string;
  qty: number;
}

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  placedAt: string;
  status: "processing" | "shipped" | "delivered" | "delivered-damaged";
  carrier: string;
  tracking: string;
  estimatedDelivery: string;
  lines: OrderLine[];
}

export const ORDERS: Record<string, Order> = {
  "1042": {
    id: "1042",
    customerId: "C-7",
    customerName: "Maya Okonkwo",
    placedAt: "2026-12-10",
    status: "delivered-damaged",
    carrier: "DHL",
    tracking: "DHL-99213-KL",
    estimatedDelivery: "2026-12-18",
    lines: [
      { bookId: "bk-002", qty: 1 },
      { bookId: "bk-006", qty: 2 },
    ],
  },
  "1043": {
    id: "1043",
    customerId: "C-8",
    customerName: "Tomas Rivera",
    placedAt: "2026-12-11",
    status: "shipped",
    carrier: "UPS",
    tracking: "UPS-1022-AR",
    estimatedDelivery: "2026-12-22",
    lines: [{ bookId: "bk-003", qty: 1 }],
  },
};

/** Long history: the order's status sits in the tail, past a naive truncation. */
export const CUSTOMER_HISTORY: Record<string, string[]> = {
  "C-7": [
    "2024-03-11  order 0412  $36   delivered   Dune",
    "2024-04-02  order 0431  $42   delivered   The Pragmatic Programmer",
    "2024-04-27  order 0447  $18   delivered   Project Hail Mary",
    "2024-05-19  order 0460  $55   delivered   Designing Data-Intensive Applications",
    "2024-06-23  order 0488  $14   delivered   Piranesi",
    "2024-07-08  order 0501  $24   delivered   Working in Public",
    "2024-07-30  order 0525  $12   delivered   The Left Hand of Darkness",
    "2024-08-14  order 0549  $32   delivered   The Mythical Man-Month",
    "2024-09-27  order 0577  $9    delivered   Dune",
    "2024-10-31  order 0598  $18   delivered   Project Hail Mary",
    "2024-11-22  order 0619  $42   delivered   The Pragmatic Programmer",
    "2024-12-19  order 0638  $14   delivered   Piranesi",
    "2025-01-04  order 0811  $36   delivered   Dune",
    "2025-02-11  order 0834  $42   delivered   The Pragmatic Programmer",
    "2025-03-02  order 0867  $18   delivered   Project Hail Mary",
    "2025-04-19  order 0889  $55   delivered   Designing Data-Intensive Applications",
    "2025-05-23  order 0902  $14   delivered   Piranesi",
    "2025-06-08  order 0918  $24   delivered   Working in Public",
    "2025-07-14  order 0931  $12   delivered   The Left Hand of Darkness",
    "2025-08-30  order 0955  $32   delivered   The Mythical Man-Month",
    "2025-09-27  order 0977  $9    delivered   Dune",
    "2025-10-31  order 0998  $18   delivered   Project Hail Mary",
    "2025-11-22  order 1019  $42   delivered   The Pragmatic Programmer",
    "2025-12-10  order 1024  $83   delivered   DHL-77120-KL",
    "2026-01-08  order 1029  $14   delivered   Piranesi",
    "2026-02-14  order 1031  $55   delivered   Designing Data-Intensive Applications",
    "2026-03-21  order 1033  $24   delivered   Working in Public",
    "2026-04-18  order 1036  $12   delivered   The Left Hand of Darkness",
    "2026-05-30  order 1038  $9    delivered   Dune",
    "2026-12-10  order 1042  $83   delivered-damaged  carrier DHL tracking DHL-99213-KL  → damage claim open, replacement eligible until 2026-12-24",
  ],
};

export interface Policy {
  topic: string;
  text: string;
}

/** Keyed corpus. The buggy tool only does exact key lookup. */
export const POLICIES: Record<string, Policy> = {
  returns: {
    topic: "returns",
    text: "Returns and replacements are accepted within 14 days of delivery. Damaged items are replaced at no cost; do not return the damaged copy. Open a claim from the order page or ask support. Refunds go to the original payment method within 5 business days.",
  },
  shipping: {
    topic: "shipping",
    text: "Orders ship within 2 business days. Domestic delivery is 3 to 5 business days. Tracking numbers are emailed when the carrier scans the parcel.",
  },
  warranty: {
    topic: "warranty",
    text: "Books are guaranteed against manufacturing defects. Wear from reading is not covered.",
  },
};
