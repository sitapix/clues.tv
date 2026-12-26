type StorageName = "localStorage" | "sessionStorage";

// works just like the real one, but it only lasts until they close the page
export function createFakeStorage(record: Record<string, string> = {}) {
    const methods = {
        getItem: (key: string) => (key in record ? record[key] : null),
        setItem: (key: string, value: string) => {
            record[key] = String(value);
        },
        removeItem: (key: string) => {
            delete record[key];
        },
        clear: () => {
            Object.keys(record).forEach(key => delete record[key]);
        },
        key: (index: number) => Object.keys(record)[index] ?? null,
        get length() {
            return Object.keys(record).length;
        }
    };

    return new Proxy(methods, {
        get(target, prop) {
            if (typeof prop !== "string" || prop in target) {
                return Reflect.get(target, prop);
            }

            return record[prop];
        },
        set(_target, prop, value) {
            if (typeof prop === "string") {
                record[prop] = String(value);
            }

            return true;
        },
        deleteProperty(_target, prop) {
            if (typeof prop === "string") {
                delete record[prop];
            }

            return true;
        },
        has(target, prop) {
            return prop in target || (typeof prop === "string" && prop in record);
        }
    });
}

export function replaceStorage(name: StorageName, record?: Record<string, string>) {
    Object.defineProperty(globalThis, name, { value: createFakeStorage(record), configurable: true });
}

const TEST_KEY = "storageTest";

function isStorageBlocked(name: StorageName) {
    try {
        const storage: Storage = Reflect.get(globalThis, name);

        // it's only full. everything that's already in there still matters
        if (storage.length) {
            return false;
        }

        storage.setItem(TEST_KEY, TEST_KEY);
        storage.removeItem(TEST_KEY);
        return false;
    } catch {
        return true;
    }
}

// some browsers don't let anyone use these if cookies are turned off, and even looking at them is an error. they can still play, but we won't recognize
// them after a refresh
for (const name of ["localStorage", "sessionStorage"] as const) {
    if (isStorageBlocked(name)) {
        replaceStorage(name);
    }
}
