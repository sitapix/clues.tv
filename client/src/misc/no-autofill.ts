// nothing that anyone types here is in their contacts or their password manager. safari guesses what a field is for from the words around it, and "your name"
// is enough for it to offer their contact card, even with autocomplete off. it leaves search fields alone, so that's what we call all of them.
// the rest is how each password manager wants to be told
export const NO_AUTOFILL = {
    name: "search",
    autoComplete: "off",
    "data-1p-ignore": "true",
    "data-bwignore": "true",
    "data-lpignore": "true",
    "data-form-type": "other"
};
