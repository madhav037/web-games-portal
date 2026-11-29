# UML notation for diagram pages

Pick by the question the picture answers. Read only the section you draw.

| Question                                                     | Diagram                     | Animate |
| ------------------------------------------------------------ | --------------------------- | ------- |
| Who calls whom, in what order? (API calls, login, webhooks)  | Sequence                    | yes     |
| What steps and decisions does a process take? (jobs, import) | Activity (with swimlanes)   | yes     |
| What states does one thing move through? (game, room)        | State machine               | yes     |
| Which parts exist and how are they wired?                    | Component                   | no      |
| Where does each part run? (servers, Cloudflare, managed DB)  | Deployment                  | no      |
| What are the tables and how do they link?                    | ER (crow's foot)            | no      |
| What are the types/classes and their relations?             | Class                       | no      |

## Sequence

- Participants across the top as boxes; a dashed vertical **lifeline** under each.
- Messages are horizontal arrows between lifelines, top to bottom in time order. Solid line + filled head = synchronous call; solid line + open head = async (queue, `sendBeacon`); dashed line = return/response, labelled with what comes back (`200 { data }`, `401 SESSION_EXPIRED`).
- A thin **activation bar** (narrow rect) on a lifeline while that participant is working.
- Alternatives and loops in a labelled frame: `alt [cached]` / `[miss]` split by a dashed line, `loop [every 5 s]`, `opt [signed in]`.
- One step per message; the steps list says what the message carries and why.

## Activity

- Start = filled circle; end = circle with a filled dot inside (activity final).
- Actions = rounded rectangles; objects/stored things = square rectangles; decision/merge = diamond with `[guard]` labels on each outgoing arrow; fork/join = thick bar.
- Swimlanes for who does the work (user, web, api, worker, feed, Cloudflare). Template: `docs/diagrams/build-flow.html`.

## State machine

- States = rounded rectangles; initial = filled circle; final = bull's-eye.
- Transitions labelled `event [guard] / action` (e.g. `health check failed ×2 / hide game`).
- Animate one transition per step, in the order a typical life runs; mention the rare paths in the steps list.

## Component

- Components = rectangles with the `«component»` keyword above the name; group by boundary (browser, Cloudflare, our containers, managed services) with a labelled dashed frame.
- Connectors labelled with protocol and direction (`HTTPS /v1`, `BullMQ jobs`, `SQL`).
- Draw only the parts the decision hinges on.

## Deployment

- Nodes = 3D boxes (rect with a parallelogram top and side) labelled `«device»`, `«server»`, `«service»`; artifacts (containers) as rectangles inside nodes.
- Links between nodes labelled with protocol and port.

## ER (crow's foot)

- Each table = rectangle with the name in a header row, then one row per key column (`PK id uuid`, `FK game_id`); add other columns only when the decision is about them.
- Relationship lines with crow's-foot ends: `||` exactly one, `o|` zero or one, `|<` one or many, `o<` zero or many. Label the line with the verb (`has`, `rates`).

## Class

- Class = rectangle with three compartments: name, attributes (`- name: Type`), operations (`+ method(arg): Return`); visibility `+` public, `-` private, `#` protected.
- Relations: inheritance = hollow triangle head; implementation = dashed line + hollow triangle; association = plain line with multiplicities (`1`, `0..*`); composition = filled diamond at the owner; aggregation = hollow diamond; dependency = dashed open arrow.
