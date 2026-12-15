import { dbConnection } from "./mongoConnection.js";

const getCollectionFn = (collection) => {
    let _col = undefined;
    return async () => {
        if(!_col) {
            const db = await dbConnection();
            _col = await db.collection(collection);
        }
        return _col;
    };
};

export const users = getCollectionFn('users');
export const reports = getCollectionFn('reports');
export const claims = getCollectionFn('claims');
export const matches = getCollectionFn('matches');
export const conversations = getCollectionFn('conversations');
export const notifications = getCollectionFn('notifications');
export const flags = getCollectionFn('flags');