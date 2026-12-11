import {users} from '../config/mongoCollections.js';
import {ObjectId} from 'mongodb';
import bcrypt from 'bcrypt';
import {
    nameCheck,
    usernameCheck,
    emailCheck,
    passwordCheck,
    signinPasswordCheck,
    roleCheck,
    cityCheck,
    stateCheck,
    idCheck
} from '../helpers.js';

const saltRounds = 10;

export const createUser = async (
    firstName,
    lastName,
    username,
    email,
    password,
    city,
    state,
    role = 'user'
) => {
    firstName = nameCheck(firstName, 'first name');
    lastName = nameCheck(lastName, "last name");
    username = usernameCheck(username);
    email = emailCheck(email);
    password = passwordCheck(password);
    city = cityCheck(city);
    state = stateCheck(state);
    role = roleCheck(role);


const userCollection = await users();

const emailTaken = await userCollection.findOne({email: email});
if(emailTaken){
    throw `there is already an account with that email`;
}

const usernameTaken = await userCollection.findOne({username: username});
if(usernameTaken){
    throw `there is already an account with that username`;
}

const hashedPassword = await bcrypt.hash(password, saltRounds);

const newUser = {
    firstName: firstName,
    lastName: lastName,
    username: username,
    email: email,
    hashedPassword: hashedPassword,
    role: role,
    city: city,
    state: state,
    createdAt: new Date()
  };

const insertInfo = await userCollection.insertOne(newUser);
  
if (!insertInfo.acknowledged || !insertInfo.insertedId) {
    throw new Error('Could not add user');
  }

  return {userCreated: true};
};

export const authenticateUser = async (email, password) => {
  email = emailCheck(email);
  password = signinPasswordCheck(password);

  const userCollection = await users();

  const user = await userCollection.findOne({email: email});
  if (!user) {
    throw `Either the email or password is invalid`;
  }

  const passwordsMatch = await bcrypt.compare(password, user.hashedPassword);
  if (!passwordsMatch) {
    throw `Either the email or password is invalid`;
  }

  return {
    _id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    email: user.email,
    role: user.role,
    city: user.city,
    state: user.state
  };
};

export const getUserById = async (id) => {
  id = idCheck(id, 'user id');

  const userCollection = await users();
  const user = await userCollection.findOne(
    {_id: new ObjectId(id)},
    {projection: {hashedPassword: 0}}
  );
  if (!user) {
    throw `user not found`;
  }

  user._id = user._id.toString();
  return user;
};

export const updateUser = async (id, firstName, lastName, username, email, city, state) => {
  id = idCheck(id, 'user id');
  firstName = nameCheck(firstName, 'first name');
  lastName = nameCheck(lastName, 'last name');
  username = usernameCheck(username);
  email = emailCheck(email);
  city = cityCheck(city);
  state = stateCheck(state);

  const userCollection = await users();
  const userId = new ObjectId(id);

  const emailTaken = await userCollection.findOne({email: email, _id: {$ne: userId}});
  if(emailTaken){
    throw `there is already and account with this email`;
  }

  const usernameTaken = await userCollection.findOne({username: username, _id: {$ne: userId}});
  if(usernameTaken){
    throw `that username is already taken`;
  }

  const updateInfo = await userCollection.updateOne(
    {_id: userId},
    {$set: {firstName, lastName, username, email, city, state}}
  );
  if(updateInfo.matchedCount === 0){
    throw `user not found`;
  }

  return await getUserById(id);
};