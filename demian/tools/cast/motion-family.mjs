export const heliaFamily = Object.freeze([
    'helia', 'hannaneh', 'negar', 'zohre', 'darya', 'ainaz', 'dandelox', 'elaheh',
    'hanna', 'kiana', 'marjan', 'mobina', 'mohana', 'setayesh', 'tiam', 'yalda',
]);

const followers = new Set(heliaFamily);
export const followsHelia = slug => followers.has(slug);
