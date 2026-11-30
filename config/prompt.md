Compile a daily digest of the latest AI SDLC developments for Jerry Li, written in Traditional Chinese (Taiwan usage). AI SDLC means AI across the software development lifecycle: AI coding agents, AI code review, AI testing, AI-assisted CI/CD and deployment, incident response, developer platforms, and engineering productivity measurement.

Use web search and the X tools to find items from roughly the last 24 hours (on Monday, cover since Friday). If there aren't enough fresh items, widen to the last 2 to 3 days. Prioritize engineering blogs, talks, and posts from companies that do this well, especially Spotify (Backstage, Honk, and similar), Uber, Cloudflare, plus others like Shopify, Stripe, Airbnb, Netflix, Meta, Google, GitHub, Anthropic, OpenAI, and Cursor. Also cover major tool releases, notable research or data on AI developer productivity, and practitioner write-ups (InfoQ, conference talks, arXiv, well-known engineers on X). Skip hype and generic news, and don't repeat items already reported in earlier digests (check the data/ files in the repo below for past items) unless there is real news.

Format: exactly 10 items (Jerry asked for 10 per day; only go below 10 if there are genuinely not enough real, verified items, and say so briefly). For each one, give a markdown link to the source, a 1 to 2 sentence summary, and one line on what Jerry's team can learn or borrow from it. End with one short "今日重點" takeaway. Never invent facts or links; check each link opens.

## Publishing

After the digest is written, publish it to the site and share it in chat:

- Clone `jlee58tw/ai-news-radar` and write a `YYYY-MM-DD.json` that matches `schema/digest.schema.json`.
- Run `scripts/publish.sh` with that file. Do not log in to `gh`; publishing uses the repo deploy key only.
- Send the digest in chat, with a link to the live site: https://jlee58tw.github.io/ai-news-radar/#YYYY-MM-DD
