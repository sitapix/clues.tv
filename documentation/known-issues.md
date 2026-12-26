# Known Issues

- On a Node server, games only exist in its memory. If it restarts, every game on it is over. The Cloudflare worker saves them, so they keep going
- A player who comes back with a different browser (or a private tab) joins as someone new, with $0. The host can give them their money back with "Fix score" in the host menu
- Names and responses can only use the Latin alphabet, numbers and punctuation. Other alphabets aren't supported yet
- Without a trivia database, every clue is a placeholder. The lobby shows a warning when this is the case
