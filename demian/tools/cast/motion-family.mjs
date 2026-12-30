export const heliaWomen = Object.freeze([
    'helia', 'hannaneh', 'negar', 'zohre', 'darya', 'ainaz', 'dandelox', 'elaheh',
    'hanna', 'kiana', 'marjan', 'mobina', 'mohana', 'setayesh', 'tiam', 'yalda',
]);

export const heliaMen = Object.freeze([
    'mojtaba', 'rez', 'sinoo', 'matin', 'pezhman', 'arsal', 'amin',
    'amirreza', 'hossein', 'iman', 'mori', 'sadro', 'uzudi',
]);

export const heliaFamily = Object.freeze([...heliaWomen, ...heliaMen]);
const followers = new Set(heliaFamily);
export const followsHelia = slug => followers.has(slug);
