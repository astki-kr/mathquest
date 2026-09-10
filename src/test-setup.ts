// jsdom has no IndexedDB, and the durability layer is worth testing for real
// rather than mocking away — the whole point of it is surviving odd failures.
import 'fake-indexeddb/auto'
