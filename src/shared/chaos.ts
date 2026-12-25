import { kindOf, type ComponentType } from "./problems.ts";

export type Effect = {
  down?: true;
  /** Share of capacity left. */
  capacity?: number;
  /** How many times slower each request gets. */
  slow?: number;
  /** Share of requests that fail. */
  errors?: number;
  /** Extra milliseconds on every connection in the design. */
  hop?: number;
  /** Caches and CDNs miss every read. */
  cold?: true;
  /** Multiplies incoming requests. */
  traffic?: number;
};
/** "target" is the one component picked by the user. A list hits every component of those kinds. */
type Chaos = { group: string; label: string; hint: string; on: "target" | "all" | ComponentType[]; effect: Effect };
const group = (name: string) => (label: string, hint: string, on: Chaos["on"], effect: Effect): Chaos => ({ group: name, label, hint, on, effect });
const infra = group("Infrastructure failures");
const network = group("Network chaos");
const app = group("Application-level chaos");
const everywhere = group("Global events");

export const CHAOS = {
  zone: infra("Availability Zone", "One zone goes dark. Everything keeps half its capacity.", "all", { capacity: 0.5 }),
  datacenter: infra("Data Center", "A whole site is lost. Only a quarter of the capacity remains.", "all", { capacity: 0.25 }),
  crash: infra("Instance Crash", "The target stops and answers nobody.", "target", { down: true }),
  slowInstance: infra("Instance Slow", "The target still works, five times slower.", "target", { slow: 5 }),
  disk: infra("Disk Failure", "Some writes fail and the rest crawl.", "target", { capacity: 0.4, errors: 0.2 }),
  corruption: infra("Disk Corruption", "Four in ten answers come back unreadable.", "target", { errors: 0.4 }),
  iops: infra("Storage IOPS", "The disk hits its limit and work piles up.", "target", { capacity: 0.3, slow: 3 }),
  files: infra("File System", "Files open slowly, and a few don't open.", "target", { slow: 2, errors: 0.1 }),
  cpu: infra("VM CPU", "A noisy neighbour takes half the processor.", "target", { capacity: 0.5, slow: 2 }),
  hardware: infra("Host Hardware", "The machine under the target dies.", "target", { down: true }),
  partition: network("Network Partition", "Most of the network can't see the target.", "target", { errors: 0.8 }),
  region: network("Cross-Region Loss", "Links between regions drop and delay traffic.", "all", { errors: 0.03, hop: 60 }),
  packets: network("Packet Loss", "Lost packets are sent again, which takes time.", "target", { errors: 0.05, slow: 2 }),
  latency: network("High Latency", "Every connection takes 100 ms longer.", "all", { hop: 100 }),
  bandwidth: network("Bandwidth Throttle", "The target's connection shrinks to a third.", "target", { capacity: 0.33 }),
  flapping: network("Connection Flap", "The target drops in and out of reach.", "target", { errors: 0.35 }),
  balancer: network("Load Balancer", "Every load balancer and gateway stops.", ["lb", "gateway"], { down: true }),
  port: network("Backend Port", "A wrong port setting refuses all connections.", "target", { errors: 1 }),
  health: network("Health Check", "Balancers keep sending work to dead servers.", ["lb", "gateway"], { errors: 0.3 }),
  tls: network("TLS Certificate", "The certificate expired. Most clients refuse to connect.", ["client"], { errors: 0.95 }),
  dns: network("DNS Resolution", "Half the visitors can't look up your address.", ["client"], { errors: 0.5 }),
  leak: app("Memory Leak", "Memory fills up and leaves less room to work.", "target", { capacity: 0.6, slow: 1.5 }),
  memory: app("Out of Memory", "The process is killed and restarts over and over.", "target", { capacity: 0.3, errors: 0.5 }),
  threads: app("Thread Pool", "Every thread is busy, so new requests wait.", "target", { capacity: 0.25, slow: 4 }),
  deadlock: app("Deadlock", "Requests wait for each other and time out.", "target", { capacity: 0.1, slow: 8 }),
  stampede: app("Cache Stampede", "Caches and CDNs are empty. Every read goes to the source.", ["cache", "cdn"], { cold: true }),
  errors: app("Error Storm", "A bad release fails six requests in ten.", "target", { errors: 0.6 }),
  spin: app("CPU Spike", "A runaway loop eats the processor.", "target", { capacity: 0.35, slow: 3 }),
  surge: everywhere("Traffic Surge", "Three times the visitors arrive at once.", "all", { traffic: 3 }),
} satisfies Record<string, Chaos>;
export type ChaosId = keyof typeof CHAOS;
export const chaosOf = (id: ChaosId): Chaos => CHAOS[id];

export type Failures = { down: string[]; events: ChaosId[]; target: string | null };
export const CALM: Failures = { down: [], events: [], target: null };

/** Whether an event would change anything about this component. */
const hits = (id: ChaosId, node: { id: string; type: ComponentType }, target: string | null) => {
  const { on } = chaosOf(id);
  const kind = kindOf(node.type);
  return on === "target" ? node.id === target : on === "all" ? kind !== "client" : on.includes(kind);
};
export const hasVictim = (id: ChaosId, nodes: { type: ComponentType }[]) => {
  const { on } = chaosOf(id);
  return typeof on === "string" || nodes.some((n) => on.includes(kindOf(n.type)));
};

/** Everything currently wrong with one component, combined. */
export function troubles(node: { id: string; type: ComponentType }, failures: Failures) {
  const total = { down: failures.down.includes(node.id), capacity: 1, slow: 1, errors: 0 };
  for (const id of failures.events) {
    if (!hits(id, node, failures.target)) continue;
    const { effect } = chaosOf(id);
    if (effect.down) total.down = true;
    total.capacity *= effect.capacity ?? 1;
    total.slow *= effect.slow ?? 1;
    total.errors = 1 - (1 - total.errors) * (1 - (effect.errors ?? 0));
  }
  return total;
}
export function globalTroubles({ events }: Failures) {
  const effects = events.map((id) => chaosOf(id).effect);
  return { hop: effects.reduce((ms, e) => ms + (e.hop ?? 0), 0), traffic: effects.reduce((x, e) => x * (e.traffic ?? 1), 1), cold: effects.some((e) => e.cold) };
}
