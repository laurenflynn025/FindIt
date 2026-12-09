import {ObjectId} from 'mongodb';
import {users} from '../config/mongoCollections.js';

// Looks up usernames for a list of user ids (strings or ObjectIds).
// Returns a Map of id string -> username. Missing users map to "Deleted user".
// Only the username is read, so no private profile details are exposed.
export const getUsernames = async (ids) => {
  const unique = [...new Set(ids.map((id) => id.toString()))];
  const result = new Map(unique.map((id) => [id, 'Deleted user']));
  if (unique.length === 0) {
    return result;
  }

  const col = await users();
  const list = await col
    .find(
      {_id: {$in: unique.map((id) => new ObjectId(id))}},
      {projection: {username: 1}}
    )
    .toArray();
  for (const user of list) {
    result.set(user._id.toString(), user.username);
  }
  return result;
};
