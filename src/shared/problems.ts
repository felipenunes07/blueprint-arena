type Component = {
  label: string;
  group: string;
  color: string;
  /** One line shown when hovering over the component in the list. */
  about: string;
  /** Requests per second one replica can handle. Rough teaching numbers, not benchmarks. */
  capacity: number;
  /** Milliseconds per request when idle. */
  latency: number;
  /** Counts as this type in checks and traffic routing. */
  as?: string;
  /** Receives copies of data that nobody waits for, so its trouble never reaches users. */
  passive?: true;
};
const make = (group: string, color: string, extra: Partial<Component> = {}) => (label: string, capacity: number, latency: number, about: string, as?: string): Component => ({ label, group, color, about, capacity, latency, as, ...extra });
const client = make("Client", "#93c5fd");
const edge = make("Traffic & Edge", "#a78bfa");
const compute = make("Compute", "#4ade80");
const storage = make("Storage", "#fbbf24");
const messaging = make("Messaging", "#fb7185");
const watch = make("Observability", "#22d3ee", { passive: true });
const network = make("Network", "#94a3b8");
const ai = make("AI & Agents", "#e879f9");
const outside = make("External", "#fdba74");

const LIST = {
  client: client("Client", Infinity, 0, "A web browser. Replicas multiply the traffic."),
  mobile: client("Mobile", Infinity, 0, "A phone app. Replicas multiply the traffic.", "client"),
  dns: edge("DNS", 200_000, 5, "Turns your domain name into an address."),
  cdn: edge("CDN", 100_000, 8, "Serves copies of files from a nearby city."),
  lb: edge("Load Balancer", 50_000, 1, "Shares requests between servers."),
  waf: edge("WAF", 30_000, 2, "Blocks bots and known attacks."),
  gateway: edge("API Gateway", 20_000, 3, "One front door that routes and limits API calls."),
  ingress: edge("Ingress", 40_000, 2, "Brings outside traffic into a cluster.", "lb"),
  app: compute("App Server", 1_000, 15, "Runs your code and answers requests."),
  worker: compute("Worker", 800, 40, "Does slow jobs in the background."),
  serverless: compute("Serverless", 2_000, 30, "Functions that start when they're needed.", "app"),
  auth: compute("Auth Service", 5_000, 8, "Checks who is calling and what they may do."),
  search: compute("Search", 3_000, 15, "Finds text quickly with its own index."),
  scheduler: compute("Scheduler", 5_000, 5, "Starts jobs at a set time."),
  notifications: compute("Notifications", 3_000, 20, "Prepares push, email and text messages.", "worker"),
  analytics: compute("Analytics", 5_000, 20, "Adds up events into reports."),
  sql: storage("SQL Database", 2_000, 12, "Tables, relations and safe transactions."),
  nosql: storage("NoSQL Database", 5_000, 6, "Huge volumes, read by a known key."),
  cache: storage("Cache", 50_000, 1, "Keeps popular answers in memory."),
  store: storage("Object Store", 10_000, 30, "Cheap, safe storage for large files."),
  warehouse: storage("Data Warehouse", 2_000, 80, "Answers big questions about old data."),
  vector: storage("Vector DB", 2_000, 20, "Finds items with a similar meaning."),
  geo: storage("Geo Index", 8_000, 5, "Finds what is near a position."),
  queue: messaging("Message Queue", 20_000, 3, "Holds jobs until a worker is free."),
  pubsub: messaging("Pub/Sub", 50_000, 4, "Sends each message to every subscriber.", "queue"),
  stream: messaging("Event Stream", 100_000, 2, "An ordered record of events that can be replayed.", "queue"),
  kafka: messaging("Kafka", 150_000, 3, "A popular event stream, split into partitions.", "queue"),
  metrics: watch("Metrics", 200_000, 2, "Numbers over time, such as requests and errors."),
  logs: watch("Logs", 100_000, 3, "What each service wrote down as it worked."),
  tracing: watch("Tracing", 100_000, 2, "Follows one request through every service."),
  alerting: watch("Alerting", 100_000, 2, "Tells someone when a number looks wrong."),
  health: watch("Health Check", 100_000, 2, "Asks each server if it's still working."),
  vpc: network("VPC", 200_000, 1, "Your own private network in the cloud."),
  subnet: network("Subnet", 200_000, 1, "A section of the network with its own rules."),
  nat: network("NAT Gateway", 50_000, 2, "Lets private servers reach the internet."),
  vpn: network("VPN", 10_000, 10, "An encrypted tunnel between networks."),
  mesh: network("Service Mesh", 50_000, 2, "Handles retries and encryption between services."),
  llm: ai("LLM Gateway", 200, 800, "Sends prompts to language models and tracks cost."),
  orchestrator: ai("Orchestrator", 500, 50, "Plans the steps an agent takes."),
  tools: ai("Tool Registry", 5_000, 5, "Lists the tools an agent may use."),
  memory: ai("Memory Fabric", 3_000, 10, "Keeps what agents learn between conversations."),
  safety: ai("Safety Mesh", 2_000, 30, "Checks what goes into and out of a model."),
  external: outside("3rd Party API", 500, 120, "A service you depend on and don't control."),
  payment: outside("Payment", 300, 250, "A provider that charges cards.", "external"),
  email: outside("Email", 1_000, 100, "A provider that delivers email.", "external"),
};
export type ComponentType = keyof typeof LIST;
export const COMPONENTS: Record<ComponentType, Component> = LIST;
export const kindOf = (type: ComponentType) => (COMPONENTS[type].as ?? type) as ComponentType;

/** A check passes when any `from` component reaches any `to` component along the arrows. */
export type Check = { label: string; hint: string; from: ComponentType[]; to: ComponentType[] };

export type Problem = {
  id: number;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  summary: string;
  tags: string[];
  category: string;
  requirements: string[];
  considerations: string[];
  /** Concept articles worth reading first. */
  topics: string[];
  checks: Check[];
  /** One drawing that passes, written as paths. See parseSolution. */
  solution: string;
  /** Normal traffic, share of reads, response time to stay under in ms, and bytes per write. */
  load: { rps: number; reads: number; latency: number; bytes: number };
};
