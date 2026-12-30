import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';

// bcrypt hash (cost 10) of a random string that is not anyone's password
const DUMMY_HASH = bcrypt.hashSync(randomUUID(), 10);

/**
 * Checks a password. Pass undefined as the hash when the account doesn't
 * exist: bcrypt still runs, so response time doesn't reveal which emails
 * have accounts.
 */
export async function verifyPassword(
  password: string,
  hash: string | undefined,
): Promise<boolean> {
  const matches = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return matches && hash !== undefined;
}
