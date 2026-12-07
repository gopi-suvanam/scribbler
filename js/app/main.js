import { scrib } from '../shared/scrib.js';
import { openModal, closeModal, toggleModal } from '../shared/modal.js';
import { APIWrapper } from './api-wrapper.js';
import {
  load_jsnb, loadFileClick, load_from_url, get_nb, get_html,
  download_js, download_html, download_nb, run_all, insert_cell,
  break_sandbox, saveLocalFile, resetNB, openFileNamesModal,
  deleteLocalFile, loadLocalFile, shareBtn, keyDown,
  openNotebookModal, closeNotebookModal, saveNotebook,
  loadAllVersions, loadNotebookEnhanced, toggleVersionsMenu,
  appendVersionToList, insitialize_page, fileDetails
} from './controller.js';
import { initialize_git, load_from_git, upload_to_git, update_owner, update_repos, initialize_from_git } from './github.js';
import {
  gitlab_initialize, gitlab_load_from_git, gitlab_upload_to_git,
  gitlab_update_owner, gitlab_update_projects, gitlab_initialize_from_git,
  gitlab_project_selected
} from './gitlab.js';
import { loadAI, setAIAPI, channelInitAI, initializeAIAPI, queryAI } from './ai-coder.js';
import { initChatbot, sendMessage } from './ai-chatbot.js';

// Expose globals required by HTML onclick handlers and user-eval'd code
window.scrib = scrib;
window.APIWrapper = APIWrapper;

window.openModal = openModal;
window.closeModal = closeModal;
window.toggleModal = toggleModal;

window.load_jsnb = load_jsnb;
window.loadFileClick = loadFileClick;
window.get_nb = get_nb;
window.run_all = run_all;
window.insert_cell = insert_cell;
window.break_sandbox = break_sandbox;
window.saveLocalFile = saveLocalFile;
window.resetNB = resetNB;
window.openFileNamesModal = openFileNamesModal;
window.deleteLocalFile = deleteLocalFile;
window.loadLocalFile = loadLocalFile;
window.shareBtn = shareBtn;
window.download_nb = download_nb;
window.download_html = download_html;
window.download_js = download_js;
window.openNotebookModal = openNotebookModal;
window.closeNotebookModal = closeNotebookModal;
window.saveNotebook = saveNotebook;
window.toggleVersionsMenu = toggleVersionsMenu;
window.loadNotebookEnhanced = loadNotebookEnhanced;

window.update_owner = update_owner;
window.update_repos = update_repos;
window.load_from_git = load_from_git;
window.upload_to_git = upload_to_git;
window.initialize_from_git = initialize_from_git;

window.gitlab_update_owner = gitlab_update_owner;
window.gitlab_update_projects = gitlab_update_projects;
window.gitlab_load_from_git = gitlab_load_from_git;
window.gitlab_upload_to_git = gitlab_upload_to_git;
window.gitlab_initialize_from_git = gitlab_initialize_from_git;
window.gitlab_project_selected = gitlab_project_selected;

window.loadAI = loadAI;
window.setAIAPI = setAIAPI;
window.sendMessage = sendMessage;

// Initialize app
insitialize_page();
initialize_git();
gitlab_initialize();
channelInitAI();
document.addEventListener('DOMContentLoaded', initChatbot);
