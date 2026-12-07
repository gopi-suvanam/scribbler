import { scrib, parse_response } from '../shared/scrib.js';
import { openModal, closeModal } from '../shared/modal.js';
import { fileDetails, load_jsnb, get_nb } from './controller.js';

const get_file_sha = async function(token, user, repo, path) {
  const url = `https://api.github.com/repos/${user}/${repo}/contents/${path}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  const data = await parse_response(response);
  return data.sha;
};

const get_file_content = async function(token, user, repo, path) {
  const url = `https://api.github.com/repos/${user}/${repo}/contents/${path}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  const data = await parse_response(response);
  return atob(data.content);
};

const upload_file_to_git = async function(token, content, user, repo, path, commitMessage) {
  const url = `https://api.github.com/repos/${user}/${repo}/contents/${path}`;
  let file_sha = null;
  try { file_sha = await get_file_sha(token, user, repo, path); } catch (e) {}

  const toBase64 = str => btoa(unescape(encodeURIComponent(str)));
  const data = JSON.stringify({
    message: commitMessage,
    content: toBase64(content),
    sha: file_sha || undefined
  });
  const response = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: data
  });
  return await parse_response(response);
};

const get_repos = async function(token, user) {
  const url = user ? `https://api.github.com/users/${user}/repos` : 'https://api.github.com/user/repos';
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  const data = await parse_response(response);
  return data.map(x => x.name);
};

const get_user = async function(token) {
  const response = await fetch('https://api.github.com/user', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  const data = await parse_response(response);
  scrib.getDom('username').innerHTML = data.name;
  return data.login;
};

export const update_owner = async function() {
  const token = scrib.getDom('token').value;
  const user = await get_user(token);
  localStorage.setItem('gh-token', token);
  scrib.getDom('user').value = user;
  update_repos();
};

export const update_repos = async function() {
  const token = scrib.getDom('token').value;
  const user = scrib.getDom('user').value;
  const repos = await get_repos(token, user);
  scrib.getDom('repos').innerHTML = repos.map(x => `<option value="${x}" />`).join('');
};

export const load_from_git = async function() {
  fileDetails.source = 'github';
  fileDetails.token = scrib.getDom('token').value;
  fileDetails.user = scrib.getDom('user').value;
  fileDetails.repo = scrib.getDom('repo').value;
  fileDetails.path = scrib.getDom('path').value;
  const nb = await get_file_content(fileDetails.token, fileDetails.user, fileDetails.repo, fileDetails.path);
  load_jsnb(nb);
  closeModal(scrib.getDom('git-import-export'));
  const nextURL = `./?jsnb=github:${fileDetails.user}/${fileDetails.repo}/${fileDetails.path}`;
  window.history.pushState({ additionalInformation: 'Updated the URL with JS' }, 'JavaScript Notebook', nextURL);
};

export const initialize_from_git = async function(link) {
  let i = link.indexOf('/');
  const user = link.slice(0, i);
  let rest = link.slice(i + 1);
  i = rest.indexOf('/');
  const repo = rest.slice(0, i);
  const path = rest.slice(i + 1);

  scrib.getDom('user').value = user;
  scrib.getDom('repo').value = repo;
  scrib.getDom('path').value = path;
  scrib.getDom('git-stars').src = `https://ghbtns.com/github-btn.html?user=${user}&repo=${repo}&type=star&count=true&size=small`;

  const url = `https://raw.githubusercontent.com/${user}/${repo}/HEAD/${path}`;
  try {
    const response = await fetch(url, { method: 'GET' });
    const data = await parse_response(response);
    load_jsnb(data);
  } catch (error) {
    console.log(error);
    openModal(scrib.getDom('git-import-export'));
  }
};

export const upload_to_git = async function() {
  fileDetails.source = 'github';
  fileDetails.token = scrib.getDom('token').value;
  fileDetails.user = scrib.getDom('user').value;
  fileDetails.repo = scrib.getDom('repo').value;
  fileDetails.path = scrib.getDom('path').value;
  fileDetails.commitMessage = scrib.getDom('commit-msg').value;

  const nb = await get_nb();
  const content = JSON.stringify(nb, undefined, 2);
  try {
    await upload_file_to_git(fileDetails.token, content, fileDetails.user, fileDetails.repo, fileDetails.path, fileDetails.commitMessage || 'JSNB File Uploaded by User');
    alert('Successfully pushed');
    closeModal(scrib.getDom('git-import-export'));
    const nextURL = `./?jsnb=github:${fileDetails.user}/${fileDetails.repo}/${fileDetails.path}`;
    window.history.pushState({ additionalInformation: 'Updated the URL with JS' }, 'JavaScript Notebook', nextURL);
  } catch (error) {
    alert('Error: ' + error);
  }
};

export const initialize_git = async function() {
  const token = localStorage.getItem('gh-token');
  if (token === null) return;
  scrib.getDom('token').value = token;
  update_owner();
};
