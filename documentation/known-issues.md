# Known Issues

- Games only exist in the server's memory. If the server restarts, every game on it is over
- A player who comes back with a different browser (or a private tab) joins as someone new, with $0. The host can give them their money back with "Fix score" in the host menu
- Names and responses can only use letters from A to Z, numbers and punctuation. Accents are removed, and other alphabets aren't supported yet
- Without `MONGO_CONNECTION_STRING`, every clue is a placeholder. The lobby shows a warning when this is the case
