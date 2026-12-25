export type Article = { slug: string; title: string; group: string; summary: string; sections: [heading: string, text: string][] };

export const ARTICLES: Article[] = [
  {
    slug: "interview", title: "How to Run the Interview", group: "Start here",
    summary: "A simple order to follow, so you never stare at a blank canvas.",
    sections: [
      ["Ask before you draw", "Spend the first few minutes on what the system must do and what it can leave out. Agree on three or four features. Then ask how many people use it, how fast it must answer and what happens if data is lost."],
      ["Do rough sums", "Turn users into requests per second, and records into storage per year. Round hard: a day has about 100,000 seconds. You only need to know whether one machine is enough, or a hundred."],
      ["Draw the simple version first", "Connect a client, an entry point, a server and a database. Walk one request through it out loud. Everything you add later should fix a problem you can name."],
      ["Then find what breaks", "Raise the traffic and ask which part fails first. Fix it, and say what the fix costs you: more money, older data or more to operate. Naming the cost is what separates strong answers."],
    ],
  },
  {
    slug: "estimation", title: "Rough Numbers", group: "Start here",
    summary: "Work out in two minutes whether you need one machine or a hundred.",
    sections: [
      ["From people to requests", "Start with daily users and what each one does. Ten million people making ten requests is 100 million a day. Divide by 100,000 seconds and you get about 1,000 requests per second. Busy hours are often two or three times the average."],
      ["From records to storage", "Multiply writes per day by the size of a record, then by the days you keep it. A million records of 1 KB is about 1 GB a day. Remember that copies and indexes can multiply the total."],
      ["Speeds worth remembering", "Reading from memory takes well under a millisecond. A trip inside one data centre takes around half a millisecond. Crossing an ocean and back takes about 100 milliseconds, and no faster server will change that."],
      ["Use the answer", "A sum is only useful if it changes the design. Say it out loud: this fits on one database, or this many images cannot live in one. Then move on."],
    ],
  },
  {
    slug: "load-balancing", title: "Load Balancing", group: "Traffic",
    summary: "Spread requests over many servers and route around broken ones.",
    sections: [
      ["What it gives you", "A load balancer gives clients one address and shares requests between servers behind it. You can add servers when it's busy, and replace one without anyone noticing."],
      ["Choosing a server", "Taking turns works when requests cost about the same. If some take much longer, send the next one to the server with the fewest open requests."],
      ["Keep servers interchangeable", "If a server keeps sessions in its own memory, its users are lost with it. Move that state to a shared cache or database, and any server can answer any request."],
      ["Watch out for", "The balancer checks each server's health. A check that also tests the database can mark every server as broken at once, and turn a slow database into a full outage."],
    ],
  },
  {
    slug: "rate-limiting", title: "Rate Limiting", group: "Traffic",
    summary: "Protect a system from too many requests, whether hostile or accidental.",
    sections: [
      ["Common methods", "A fixed window counts requests per minute and is easy to build, but allows a double burst around the change of minute. A token bucket refills steadily and lets short bursts through, which suits most APIs."],
      ["Counting across servers", "Each server sees only part of the traffic, so counters belong in a shared cache. Read and update in one atomic step, or two servers will both let the last request through."],
      ["Being polite about it", "Answer with status 429 and say when to try again. Good clients will wait, and yours should do the same when others limit you."],
      ["When the counter fails", "Letting everything through keeps the product working but unprotected. Blocking everything is safer and takes you offline. Decide per endpoint, before it happens."],
    ],
  },
  {
    slug: "cdn", title: "Content Delivery Networks", group: "Traffic",
    summary: "Keep copies of files close to the people who want them.",
    sections: [
      ["Why distance matters", "A trip across an ocean and back takes over 100 ms, however fast your servers are. A CDN answers from a nearby city and passes on only what it doesn't have."],
      ["What to put there", "Images, video, scripts and any page that is the same for everyone. Personal pages need care: a wrong cache rule can show one person's data to another."],
      ["Changing a file", "Asking every location to forget a file is slow and easy to get wrong. Put a version in the file's name instead. A new version is a new address, and the old one just ages out."],
      ["Watch out for", "When a popular file expires everywhere at once, your origin gets all the requests together. An extra shared layer between the edge and the origin absorbs that."],
    ],
  },
  {
    slug: "api-design", title: "Designing an API", group: "Traffic",
    summary: "Agree on what goes in and out before you draw what happens inside.",
    sections: [
      ["Name the few calls that matter", "List three or four calls that cover the main features, with what each takes and returns. This shows early whether you and the interviewer have the same system in mind."],
      ["Return lists in pages", "Page numbers skip or repeat items when new ones arrive. A cursor that says \"after this item\" stays correct and is quick for the database."],
      ["Expect every call to be repeated", "Networks fail after the work is done but before the answer arrives. Let clients send a unique key with each change, so a retry has no second effect."],
      ["Change without breaking anyone", "Adding an optional field is safe. Removing one or changing its meaning is not. When you must, offer both versions for a while and watch who still uses the old one."],
    ],
  },
  {
    slug: "caching", title: "Caching", group: "Data",
    summary: "Answer repeated reads from memory and spare the database.",
    sections: [
      ["The usual pattern", "Look in the cache first. On a miss, read the database, store the result and return it. If nine reads in ten hit, the database sees a tenth of the reads."],
      ["Keeping it fresh", "Give every entry an expiry, and delete it when the data changes. Deleting is safer than updating, because two updates arriving in the wrong order can leave the old value behind."],
      ["When a hot entry expires", "Thousands of requests can miss at once and rush to the database. Let one request rebuild the entry while the others wait or use the old value. Adding some randomness to expiry times helps too."],
      ["Watch out for", "If the system can't survive an empty cache, the cache has become a critical part. Try the Cold cache switch in the Chaos tab and see what your database does."],
    ],
  },
  {
    slug: "databases", title: "Choosing a Database", group: "Data",
    summary: "Pick between SQL and NoSQL by looking at how you read and write.",
    sections: [
      ["When SQL fits", "Data with relationships, questions you can't predict and changes that must happen together. Orders, payments and bookings belong here. It is a good default until the numbers say otherwise."],
      ["When NoSQL fits", "Very large volumes that you always read by a known key, such as messages by conversation. You design tables around the questions, so a new question can mean a new table."],
      ["Indexes", "An index finds rows without reading the whole table. Each one also has to be updated on every write, so add those your queries use and no more."],
      ["Copies for reading", "Read replicas share the load and are ready if the main database fails. They run slightly behind, so someone may not see what they just saved. Send that person's reads to the main one for a moment."],
    ],
  },
  {
    slug: "sharding", title: "Sharding", group: "Data",
    summary: "Split data across machines when one can no longer hold it or keep up.",
    sections: [
      ["When to do it", "Later than you think. Better indexes, a cache, read replicas and a larger machine are all simpler. Shard when writes or storage outgrow one machine."],
      ["Choosing the key", "The key decides which machine holds a row. It should spread the load evenly and keep together what you read together. For chat, that is the conversation."],
      ["Adding machines", "Dividing by the number of machines moves nearly everything when that number changes. Consistent hashing, or many small fixed partitions, moves only a fair share."],
      ["Watch out for", "One celebrity or huge customer can overload a single shard. Questions that span shards become slow, and changing two shards together becomes hard."],
    ],
  },
  {
    slug: "replication", title: "Replication", group: "Data",
    summary: "Keep copies of your data to survive failures and serve more reads.",
    sections: [
      ["One leader, several copies", "All writes go to one database, which passes them on to its copies. Reads can go to any copy. This suits the many systems that read far more than they write."],
      ["Copies run behind", "Someone saves a change, reads from a copy and sees the old value. For a moment after a write, send that person to the leader. Everyone else can wait."],
      ["Wait for the copies, or not", "Waiting for a copy to confirm makes writes slower and safer. Not waiting is fast, but the newest changes are lost if the leader dies. Many systems wait for one copy."],
      ["When the leader fails", "A copy takes over. The danger is an old leader that comes back and still accepts writes. Something must make sure there is only one. And a copy is not a backup: a mistaken delete is copied too."],
    ],
  },
  {
    slug: "object-storage", title: "Object Storage", group: "Data",
    summary: "Keep large files somewhere cheap, safe and separate from the database.",
    sections: [
      ["What it is for", "Photos, video, backups and logs: things you write once and read whole. Storage grows without planning, and copies are kept for you."],
      ["Split the record from the file", "Keep the owner, size and name in a database, with a pointer to the file. Save the file first and the record second, so that no record points to nothing."],
      ["Uploading directly", "Give the client a signed link that works for a few minutes. The file goes straight to storage and never passes through your servers."],
      ["Large uploads", "Send big files in parts. After a dropped connection only the missing part is sent again, and several parts can travel at once."],
    ],
  },
  {
    slug: "ids", title: "Generating IDs", group: "Data",
    summary: "Name things uniquely when many machines create them at once.",
    sections: [
      ["Counting up", "A database counter is simple and short, but every new record has to ask one place. It also reveals how many records you have."],
      ["Random IDs", "A random 128-bit value needs no coordination and practically never repeats. It is long, has no order and scatters writes across an index."],
      ["Time plus machine", "Combine a timestamp, a machine number and a small counter into 64 bits. IDs sort roughly by time and need no shared step. They do depend on well-behaved clocks."],
      ["Short codes for people", "Seven characters from letters and digits give about 3.5 trillion combinations. If the code protects something private, it must be random rather than counted."],
    ],
  },
  {
    slug: "consistency", title: "Consistency", group: "Data",
    summary: "Decide how out of date an answer may be, one feature at a time.",
    sections: [
      ["Strong or eventual", "With strong consistency every read sees the latest write, at the cost of waiting. With eventual consistency copies catch up a little later. Most products need both, in different places."],
      ["Ask what a mistake costs", "A like count that is five seconds old harms nobody. The same seat sold twice does. Pay for strong consistency only where being wrong is expensive."],
      ["Preventing double updates", "Lock the row while you work, or save a version number and refuse the write if it has changed. Locks suit busy rows. Version checks suit rows that seldom clash."],
      ["When the network splits", "Machines that can't talk must either refuse some requests or risk disagreeing. A bank refuses. A shopping basket accepts both and merges later."],
    ],
  },
  {
    slug: "queues", title: "Message Queues", group: "Async work",
    summary: "Accept work now and do it when there is room.",
    sections: [
      ["Why use one", "The user gets an answer as soon as the job is written down. A burst becomes a longer queue instead of an error, and the slow part can fail and recover by itself."],
      ["At least once", "Most queues repeat a message if the worker dies before confirming it. Your worker will sometimes see the same job twice and must cope with that."],
      ["Jobs that never succeed", "After several failures, move the message to a separate queue and tell someone. Otherwise one bad message is retried forever and blocks the rest."],
      ["Watch out for", "A queue hides overload. If work arrives faster than it is done, the wait only grows. Watch the age of the oldest message, and try too few workers in the simulator."],
    ],
  },
  {
    slug: "streams", title: "Event Streams", group: "Async work",
    summary: "Keep an ordered record of events that many readers can follow.",
    sections: [
      ["How it differs from a queue", "A queue forgets a message once it's handled. A stream keeps it for days, and each reader remembers its own place. New readers can start from the beginning."],
      ["Partitions and order", "Order is kept within a partition, not across them. Use the same key for events that must stay in order, such as everything about one delivery."],
      ["Replaying", "After fixing a bug, go back and process the events again. That only works if handling an event twice does no harm."],
      ["Watch out for", "Each partition is read by one worker per group, so partitions limit how far you can scale. One very busy key can still overload its partition."],
    ],
  },
  {
    slug: "fan-out", title: "Fan-out", group: "Async work",
    summary: "Deliver one post to many followers without falling over.",
    sections: [
      ["On write", "Copy each new post into every follower's timeline. Reading is then a single lookup. One post by someone with ten million followers means ten million writes."],
      ["On read", "Gather recent posts from everyone the person follows when they open the app. Posting is cheap, and reading is slow for people who follow many accounts."],
      ["Mixing both", "Copy posts for ordinary accounts and look up the famous ones at read time. This is the usual answer, and explaining why matters more than the name."],
      ["Save work", "Skip people who haven't opened the app for weeks. Store only post IDs, and limit each timeline to a few hundred entries."],
    ],
  },
  {
    slug: "scheduling", title: "Scheduled Work", group: "Async work",
    summary: "Run the right job at the right time, once, even when machines fail.",
    sections: [
      ["Separate deciding from doing", "A small scheduler finds jobs that are due and puts them on a queue. Workers do the work. A slow job then never delays the next one."],
      ["Finding what is due", "Store the next run time and index it. Every few seconds, take the jobs whose time has passed. Each scheduler should claim a job before queueing it, so two don't pick the same one."],
      ["Assume jobs run twice", "A worker can finish and die before saying so, and the job runs again. Make a second run harmless, for example by recording which day a report was sent for."],
      ["Avoid the midnight rush", "People like round times, so thousands of jobs start at midnight. Spread the ones that can move over a few minutes. Take care with time zones too: on the day the clocks change, some hours happen twice or never."],
    ],
  },
  {
    slug: "idempotency", title: "Idempotency", group: "Reliability",
    summary: "Make a repeated request harmless, because it will be repeated.",
    sections: [
      ["The problem", "A client sends a payment and the connection drops. Did it work? The client can only try again, and your system must not charge twice."],
      ["Idempotency keys", "The client creates a unique key per action and sends it with every attempt. Save the key together with the result. If the key is already there, return the saved result."],
      ["Do it in one step", "Checking and then saving leaves a gap where two requests both pass. Let a unique constraint in the database decide which one came first."],
      ["Choose natural operations", "Setting a value to 5 can be repeated safely. Adding 5 can't. Often a small change in the design removes the problem altogether."],
    ],
  },
  {
    slug: "reliability", title: "Surviving Failures", group: "Reliability",
    summary: "Expect parts to fail and decide what users see when they do.",
    sections: [
      ["Remove single points", "Look at each box and imagine it gone. If everything stops, add a second one in another location. Use the Take down switches in the Chaos tab to check."],
      ["Set timeouts", "Without a limit, one slow service holds requests until every server is stuck waiting. Give each call a time limit shorter than the caller's own."],
      ["Retry with care", "Wait longer after each failure and add randomness, so clients don't return in step. Limit the attempts. Retrying against an overloaded service makes it worse."],
      ["Fail in part", "After repeated errors, stop calling the broken service for a while. Show the page without recommendations rather than no page at all."],
    ],
  },
  {
    slug: "observability", title: "Knowing What Is Wrong", group: "Reliability",
    summary: "See a problem before your users write to you about it.",
    sections: [
      ["Three kinds of evidence", "Metrics are numbers over time and tell you that something is wrong. Traces follow one request and show where. Logs hold the details and usually explain why."],
      ["Measure what users feel", "Watch how many requests arrive, how many fail and how long they take. A busy processor is not a problem if answers are still quick."],
      ["Averages hide pain", "If 99 requests take 50 ms and one takes 5 seconds, the average looks fine. Look at the slowest one in a hundred, because heavy users meet it every day."],
      ["Alerts worth waking up for", "Alert when users are affected and someone can act. An alert that people learn to ignore is worse than none. Everything else belongs on a chart for the morning."],
    ],
  },
  {
    slug: "security", title: "Security Basics", group: "Reliability",
    summary: "Know who is calling, what they may do and what to distrust.",
    sections: [
      ["Two different questions", "Authentication asks who you are. Authorization asks whether you may do this. Check the second on every request, for the exact record requested."],
      ["Sessions and tokens", "A session is looked up on each request and is easy to cancel. A signed token needs no lookup but works until it expires. Short-lived tokens with a longer refresh token balance the two."],
      ["Passwords", "Store them with a slow, salted hash made for passwords. If the database leaks, each guess stays expensive. Limit attempts by account and by address."],
      ["Running other people's input", "Treat uploads, links and code from users as hostile. Isolate where they are processed, limit time and memory, and block access to your own network."],
    ],
  },
  {
    slug: "realtime", title: "Real-time Updates", group: "Building blocks",
    summary: "Push news to the browser instead of waiting for it to ask.",
    sections: [
      ["Three ways", "Polling asks every few seconds and works everywhere. Server-sent events push one way over plain HTTP. WebSockets go both ways, which chat and editors need."],
      ["Finding the right server", "Each user is connected to one server. Send messages through pub/sub, and every server passes on those meant for its own users."],
      ["Reconnecting", "Phones lose their connection all day. The client should say which message it saw last and receive what it missed. Never rely on the connection for storage."],
      ["Watch out for", "When a server restarts, thousands of clients reconnect together. Have them wait a random moment first."],
    ],
  },
  {
    slug: "search", title: "Search Indexes", group: "Building blocks",
    summary: "Find text quickly and put the best results first.",
    sections: [
      ["How it works", "An inverted index lists, for each word, the documents that contain it. Searching means combining a few lists instead of reading every document."],
      ["Keep it separate", "The database holds the truth and the index is a copy built for searching. Send changes through a queue. If the index is lost, you can build it again."],
      ["Ranking", "Rare words count for more than common ones. Then add what matters to your product, such as freshness, popularity or distance."],
      ["Watch out for", "The index runs slightly behind, so a new item may not be found at once. Going deep into results is slow as well, so continue from the last result instead of a page number."],
    ],
  },
  {
    slug: "geo", title: "Location Search", group: "Building blocks",
    summary: "Answer \"what is near me?\" without measuring every distance.",
    sections: [
      ["Divide the map", "Give every area of the map a cell ID. Finding what is nearby becomes looking up a few cells, then measuring real distances for that short list."],
      ["Geohash and quadtree", "A geohash turns a position into text where a longer shared start usually means closer. A quadtree splits busy cells further, so city centres get smaller ones."],
      ["Mind the edges", "Two shops across the street can fall in different cells. Always search the neighbouring cells too."],
      ["Things that move", "Keep moving positions in memory with a short expiry. Update only when something has moved far enough to matter."],
    ],
  },
  {
    slug: "analytics", title: "Analytics Pipelines", group: "Building blocks",
    summary: "Turn a flood of events into numbers people can trust.",
    sections: [
      ["Keep it apart", "A report that reads a year of orders will slow down the shop. Copy data to a warehouse built for large scans, and leave the main database alone."],
      ["Batch or streaming", "Batch jobs run every hour or night and are easy to repeat. Streaming gives numbers in seconds and is harder to get right. Ask who needs the number that fast."],
      ["Late events", "Phones go offline and send events hours later. Group by when it happened, wait a while, and decide how to correct totals already shown."],
      ["Keep the raw data", "Store the original events cheaply in object storage. When a definition changes or a bug appears, you can calculate everything again."],
    ],
  },
  {
    slug: "vector-search", title: "Searching by Meaning", group: "Building blocks",
    summary: "Find things that are similar, even when they share no words.",
    sections: [
      ["Turning things into numbers", "A model turns a text or picture into a long list of numbers, called an embedding. Things with a similar meaning get lists that are close together."],
      ["Finding the closest ones", "Comparing with every item is exact and slow. A vector index looks only in promising places. It sometimes misses a match, and in return answers in milliseconds."],
      ["Combine it with other search", "Meaning is poor at exact things such as names, codes and part numbers. Run a word search as well and merge the results. Apply filters such as price and permission inside the search, not after it."],
      ["Changing the model", "Lists made by different models can't be compared. A new model means processing every item again. Build the new index beside the old one, then switch."],
    ],
  },
  {
    slug: "llm-apps", title: "Building on Language Models", group: "Building blocks",
    summary: "Use a model that is slow, costly and sometimes wrong, and still ship something reliable.",
    sections: [
      ["Plan for slow answers", "A full answer can take many seconds. Show words as they arrive, and move long jobs to a queue. Each running request holds a connection open, so count those as well as requests per second."],
      ["Control the cost", "You pay for the text you send and the text you get back. Keep prompts short, limit use per person, and give simple questions to a smaller model."],
      ["Give it the facts", "A model can sound certain and be wrong. Find the relevant documents first, include them in the prompt and ask for sources. People can then check the answer."],
      ["Never trust the output", "Text from a user or a web page can contain instructions meant for the model. Check permissions in your own code, let the model use only a few approved tools, and ask a person before anything that can't be undone."],
    ],
  },
];
export const findArticle = (slug: string) => ARTICLES.find((a) => a.slug === slug);
