// Checked-in public pointers and original, fictional expedition content.
// Coordinates, colors, questions and lanterns are game data, never observations.
const HarborFixture = {
  version: 'phantom-harbor/1',
  map: 'Phantom World',
  district: 'Phantom',
  sites: [
    {
      name: "Phantom", slug: "phantom", place: "Engine House",
      role: "Home engine", job: "Brings coding agents, conversations and reviews into one workbench.",
      tasks: ["Review an agent’s work","Find a licensed image"], answer: 0,
      x: 450, y: 424, color: '#ffb552',
      head: 'fb600babd1e1207f08671d4bb5ecd92fae1b6fb8',
      blob: 'b8ccf457400ae67a012e167af1f696cc63c7dcc6'
    },
    {
      name: "Phantom Secrets", slug: "phantom-secrets", place: "Tide Vault",
      role: "Credentials", job: "Keeps API keys in a local vault and supplies them on configured routes.",
      tasks: ["Correct a dictated name","Use a key from a local vault"], answer: 1,
      x: 300, y: 163, color: '#53e5c2',
      head: 'd3ad9fa0dff624237fcb35bd44a2be46c9e22421',
      blob: '6c210940d39618c9cd8c8d2b382f32255a22e3df'
    },
    {
      name: "Locus", slug: "locus", place: "North Light",
      role: "Session identity", job: "Pins a coding agent’s session to the intended account.",
      tasks: ["Pin a session to an account","Set up a new service"], answer: 0,
      x: 600, y: 163, color: '#ff8360',
      head: 'f64aa7f7e7b1e0cc2c407b90d80b5e6342c7af04',
      blob: '84c5a57094fa6cd4ff45b755b13fdcaed95381e1'
    },
    {
      name: "Lexicon", slug: "lexicon", place: "Echo Hall",
      role: "Dictation", job: "Corrects the names and terms that speech recognition misheard.",
      tasks: ["Inspect an install script","Fix a name in a transcript"], answer: 1,
      x: 900, y: 163, color: '#f3b55b',
      head: '9095804062e424c9594e596fb1e2a52d41033592',
      blob: '2c25e43343440c05fb7cf18d51e0b4b45720dd62'
    },
    {
      name: "ashlr-plugin", slug: "ashlr-plugin", place: "Spark Works",
      role: "Agent tools", job: "Shortens tool results for coding agents, including search and shell output.",
      tasks: ["Open a Markdown document","Shorten a long search result"], answer: 1,
      x: 150, y: 424, color: '#bc9bff',
      head: '4049baa3fd75527db723323b827a78b49dc161da',
      blob: '7de8129391ea62ab4b811c8d365769024734e310'
    },
    {
      name: "Ashlr MD", slug: "ashlr-md", place: "Folio House",
      role: "Markdown", job: "Opens Markdown documents and lets agents work with them through MCP.",
      tasks: ["Edit a Markdown note","Store a service key"], answer: 0,
      x: 750, y: 424, color: '#85e398',
      head: '4a16efb7e09acef72a42ac5f17fb49130d50f7ec',
      blob: 'd23dba9755806ceedbd7cec468d1ab495ea9287d'
    },
    {
      name: "Ashlr Stack", slug: "ashlr-stack", place: "Crane Yard",
      role: "Provisioning", job: "Provisions services and stores the resulting keys in Phantom Secrets.",
      tasks: ["Set up a service and save its key","Pin a session to an account"], answer: 0,
      x: 1050, y: 424, color: '#ffbc56',
      head: 'c6a649622caa5ee07ffb5b9626b73170d99b1317',
      blob: '8b2bb93a6aca0b6b49fbe3e81919c01e8c84220b'
    },
    {
      name: "BinShield", slug: "binshield", place: "Iron Gate",
      role: "Package inspection", job: "Inspects package installation scripts and native binaries in dependencies.",
      tasks: ["Choose an image license","Inspect a package before install"], answer: 1,
      x: 300, y: 685, color: '#f18b9a',
      head: 'c1754986188937cc7350b56176b1ad7fdc459ea4',
      blob: 'f963710a95e5d7e638da180c1cf75a9c8568c235'
    },
    {
      name: "WebFetch", slug: "webfetch", place: "Glass Point",
      role: "Image search", job: "Finds images and lets you filter by license.",
      tasks: ["Find images by license","Review an agent’s work"], answer: 0,
      x: 600, y: 685, color: '#6cdafe',
      head: '3a7aebf32de714f2707ef5b2e66a30eaa38350ee',
      blob: '4ff12db701d1afcf538493bc8297685c97f887f9'
    },
    {
      name: "Core Efficiency", slug: "ashlr-core-efficiency", place: "Cascade Mill",
      role: "Context budget", job: "Provides tools to compress and budget the context sent to a model.",
      tasks: ["Correct a dictated phrase","Fit context into a token budget"], answer: 1,
      x: 900, y: 685, color: '#70ded5',
      head: 'dc0190302e5dcac46ed630f04dbd9dcad2725f4b',
      blob: 'c7e76dbed6ca128d54574612911150acf5a98aa4'
    }
  ],
  // Only these two layout axes allow walks. Entries run west to east or north to south.
  rows: [[1, 2, 3], [4, 0, 5, 6], [7, 8, 9]],
  columns: [[4, 7], [1, 0, 8], [2, 5, 9], [3, 6]],
  replay: {
    "schema": "world.public-tape.v1",
    "repo": "ashlrai/phantom",
    "pr": 14518,
    "head": "41d43461d7242b1d9e868a9ac1b7e9cb8786962d",
    "opened": "2026-12-17T22:50:40Z",
    "run": 50177037388,
    "check": {
      "id": 154739757937,
      "head_sha": "41d43461d7242b1d9e868a9ac1b7e9cb8786962d",
      "created_at": "2026-12-17T22:50:44Z",
      "started_at": "2026-12-17T22:51:02Z",
      "completed_at": "2026-12-17T22:53:05Z",
      "conclusion": "success",
      "run_attempt": 1
    },
    "publication": {
      "pr": 14518,
      "base": "master",
      "head": "41d43461d7242b1d9e868a9ac1b7e9cb8786962d",
      "merged": true,
      "merged_at": "2026-12-17T22:56:30Z",
      "commit": "90d71f5cd4aba3c1d2cd7fef645094e900983418"
    }
  }
};

if (typeof module !== 'undefined') module.exports = HarborFixture;
