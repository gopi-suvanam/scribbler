import { scrib } from '../shared/scrib.js';
import { openModal, closeModal } from '../shared/modal.js';
import { fileDetails, load_jsnb, get_nb } from './controller.js';

const gitlab_get_file_sha = async function(token, projectId, path, baseUrl = 'https://gitlab.com') {
  const encodedPath = encodeURIComponent(path).replace(/\./g, '%2E');
  const url = `${baseUrl}/api/v4/projects/${projectId}/repository/files/${encodedPath}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  return data.blob_id;
};

const gitlab_get_file_content = async function(token, projectId, path, baseUrl = 'https://gitlab.com') {
  const encodedPath = encodeURIComponent(path).replace(/\./g, '%2E');
  const rawUrl = `${baseUrl}/api/v4/projects/${projectId}/repository/files/${encodedPath}/raw`;
  try {
    const rawResponse = await fetch(rawUrl, { method: 'GET', headers: { Authorization: `Bearer ${token}` } });
    if (rawResponse.ok) return await rawResponse.text();
  } catch (e) {}

  const url = `${baseUrl}/api/v4/projects/${projectId}/repository/files/${encodedPath}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to fetch file: ${response.status} ${response.statusText}`);
  }
  const data = await response.json();
  if (data.content) return atob(data.content.replace(/\n/g, ''));
  throw new Error('No content found in GitLab response');
};

const gitlab_upload_file = async function(token, content, projectId, path, commitMessage, baseUrl = 'https://gitlab.com') {
  const encodedPath = encodeURIComponent(path).replace(/\./g, '%2E');
  const url = `${baseUrl}/api/v4/projects/${projectId}/repository/files/${encodedPath}`;
  let fileExists = false;
  try { await gitlab_get_file_sha(token, projectId, path, baseUrl); fileExists = true; } catch (e) {}

  const toBase64 = str => btoa(unescape(encodeURIComponent(str)));
  const data = JSON.stringify({ branch: 'main', content: toBase64(content), commit_message: commitMessage, encoding: 'base64' });
  const method = fileExists ? 'PUT' : 'POST';
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: data
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(`GitLab API Error: ${response.status} - ${errorData.message || response.statusText}`);
  }
  return await response.json();
};

const gitlab_get_projects = async function(token, baseUrl = 'https://gitlab.com') {
  const url = `${baseUrl}/api/v4/projects?membership=true&per_page=100`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  if (!response.ok) throw new Error(`Failed to fetch projects: ${response.status} ${response.statusText}`);
  const data = await response.json();
  return data.map(p => ({ id: p.id, name: p.name, path_with_namespace: p.path_with_namespace }));
};

const gitlab_get_user = async function(token, baseUrl = 'https://gitlab.com') {
  const response = await fetch(`${baseUrl}/api/v4/user`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  if (!response.ok) throw new Error(`Failed to fetch user: ${response.status} ${response.statusText}`);
  return await response.json();
};

export const gitlab_update_owner = async function() {
  const token = scrib.getDom('gitlab-token').value;
  const baseUrl = scrib.getDom('gitlab-url').value || 'https://gitlab.com';
  if (!token) { alert('Please enter a GitLab access token'); return; }
  try {
    const user = await gitlab_get_user(token, baseUrl);
    localStorage.setItem('gitlab-token', token);
    localStorage.setItem('gitlab-url', baseUrl);
    scrib.getDom('gitlab-username').innerHTML = user.name || user.username;
    scrib.getDom('gitlab-user').value = user.username;
    gitlab_update_projects();
  } catch (error) {
    alert('Error connecting to GitLab: ' + error.message);
  }
};

export const gitlab_update_projects = async function() {
  const token = scrib.getDom('gitlab-token').value;
  const baseUrl = scrib.getDom('gitlab-url').value || 'https://gitlab.com';
  try {
    const projects = await gitlab_get_projects(token, baseUrl);
    scrib.getDom('gitlab-projects').innerHTML = projects.map(p =>
      `<option value="${p.id}" data-name="${p.path_with_namespace}">${p.path_with_namespace}</option>`
    ).join('');
  } catch (error) {
    alert('Error fetching projects: ' + error.message);
  }
};

export const gitlab_load_from_git = async function() {
  const token = scrib.getDom('gitlab-token').value;
  const baseUrl = scrib.getDom('gitlab-url').value || 'https://gitlab.com';
  const projectId = scrib.getDom('gitlab-project').value;
  const path = scrib.getDom('gitlab-path').value;
  if (!token || !projectId || !path) { alert('Please fill in all required fields (Token, Project, Path)'); return; }
  try {
    fileDetails.source = 'gitlab';
    fileDetails.token = token;
    fileDetails.baseUrl = baseUrl;
    fileDetails.projectId = projectId;
    fileDetails.path = path;
    const nbContent = await gitlab_get_file_content(token, projectId, path, baseUrl);
    load_jsnb(JSON.parse(nbContent));
    closeModal(scrib.getDom('gitlab-import-export'));
    window.history.pushState({}, 'JavaScript Notebook', `./?jsnb=gitlab:${projectId}/${path}`);
    alert('Successfully loaded from GitLab!');
  } catch (error) {
    alert('Error loading from GitLab: ' + error.message);
  }
};

export const gitlab_upload_to_git = async function() {
  const token = scrib.getDom('gitlab-token').value;
  const baseUrl = scrib.getDom('gitlab-url').value || 'https://gitlab.com';
  const projectId = scrib.getDom('gitlab-project').value;
  const path = scrib.getDom('gitlab-path').value;
  const commitMessage = scrib.getDom('gitlab-commit-msg').value || 'JSNB File Uploaded by User';
  if (!token || !projectId || !path) { alert('Please fill in all required fields (Token, Project, Path)'); return; }
  try {
    fileDetails.source = 'gitlab';
    fileDetails.token = token;
    fileDetails.baseUrl = baseUrl;
    fileDetails.projectId = projectId;
    fileDetails.path = path;
    const nb = await get_nb();
    await gitlab_upload_file(token, JSON.stringify(nb, undefined, 2), projectId, path, commitMessage, baseUrl);
    alert('Successfully pushed to GitLab');
    closeModal(scrib.getDom('gitlab-import-export'));
    window.history.pushState({}, 'JavaScript Notebook', `./?jsnb=gitlab:${projectId}/${path}`);
  } catch (error) {
    alert('Error uploading to GitLab: ' + error.message);
  }
};

export const gitlab_initialize_from_git = async function(link) {
  let baseUrl = 'https://gitlab.com';
  let projectId, path;
  if (link.includes('://')) {
    const parts = link.split('/');
    baseUrl = parts[0] + '//' + parts[1];
    projectId = parts[2];
    path = parts.slice(3).join('/');
  } else {
    const parts = link.split('/');
    projectId = parts[0];
    path = parts.slice(1).join('/');
  }
  scrib.getDom('gitlab-url').value = baseUrl;
  scrib.getDom('gitlab-project').value = projectId;
  scrib.getDom('gitlab-path').value = path;
  try {
    const encodedPath = encodeURIComponent(path).replace(/\./g, '%2E');
    const url = `${baseUrl}/api/v4/projects/${projectId}/repository/files/${encodedPath}/raw`;
    const response = await fetch(url, { method: 'GET' });
    if (response.ok) {
      try { load_jsnb(JSON.parse(await response.text())); return; } catch (e) {}
    }
    openModal(scrib.getDom('gitlab-import-export'));
  } catch (error) {
    openModal(scrib.getDom('gitlab-import-export'));
  }
};

export const gitlab_project_selected = function() {
  const projectInput = scrib.getDom('gitlab-project');
  const selectedOption = document.querySelector(`#gitlab-projects option[value="${projectInput.value}"]`);
  if (selectedOption) projectInput.value = selectedOption.value;
};

export const gitlab_initialize = async function() {
  const token = localStorage.getItem('gitlab-token');
  const baseUrl = localStorage.getItem('gitlab-url');
  if (token === null) return;
  scrib.getDom('gitlab-token').value = token;
  if (baseUrl) scrib.getDom('gitlab-url').value = baseUrl;
  gitlab_update_owner();
};
