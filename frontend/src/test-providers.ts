// What the tests get besides their own providers. They do not read app.config.ts by themselves, and
// would check values written the American way. Importing from it also registers the data of
// Portuguese.
import { localeProviders } from './app/app.config';

export default localeProviders;
