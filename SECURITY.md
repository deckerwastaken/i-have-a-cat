# Security

I have a cat runs locally inside your agent's hook. It never opens a network connection, and it only writes to `.ihaveacat/stats.json` when it blocks a prompt.

If it fails, it **fails open**: a crash, bad input or unknown payload lets the prompt through, so it can never lock you out of your agent.

To report a vulnerability, use GitHub's private "Report a vulnerability" button on this repo, not a public issue.
