import {encodeCheckpoint, decodeCheckpoint} from './checkpoint.js';
import {ERAS, LESSONS} from './data.js';

function destination({state, lessonId, session}) {
  const lesson = LESSONS.find(item => item.id === lessonId);
  const place = session ? `${lesson.title} · Question ${session.index + 1} of ${session.questions.length}`
    : lesson ? `${lesson.title} · Lesson notes` : 'Ground Zero graduation';
  return `${ERAS[state.era].short} · ${place}`;
}

export function showCheckpointDialog({dialog, current, preview, restore, hasActiveQuiz}) {
  const code = encodeCheckpoint(current.checkpoint);
  const d = dialog('Ground Zero checkpoint', `
    <div class="checkpoint-entry">
      <p>Take your place in Ground Zero to another device. Copy a fresh code each time you stop training.</p>
      <section class="checkpoint-ticket">
        <label for="current-checkpoint">Your current code</label>
        <div class="checkpoint-code-row">
          <input id="current-checkpoint" readonly spellcheck="false">
          <button type="button" class="secondary checkpoint-copy">Copy code</button>
        </div>
        <p class="checkpoint-place"></p>
        <p class="small checkpoint-copy-status" role="status"></p>
      </section>
      <form class="checkpoint-form">
        <label for="incoming-checkpoint">Checkpoint code</label>
        <p id="checkpoint-help">Enter the eight characters from your other device.</p>
        <input id="incoming-checkpoint" placeholder="XXXX-XXXX" autocomplete="off"
          autocapitalize="characters" spellcheck="false" aria-describedby="checkpoint-help checkpoint-error">
        <p id="checkpoint-error" role="alert"></p>
        <button type="submit" class="primary">Preview checkpoint</button>
      </form>
      <p class="small checkpoint-scope">The code carries one era’s completed chapters and current lesson quiz. XP, mastery and review history stay on each device. Use Save for a full progress backup.</p>
    </div>
    <section class="checkpoint-preview" hidden>
      <h3 tabindex="-1">Resume this checkpoint?</h3>
      <p class="checkpoint-destination"></p>
      <p class="checkpoint-chapters"></p>
      ${hasActiveQuiz ? '<p>Resuming will replace the quiz open in this tab. Your recorded practice history stays saved.</p>' : ''}
      <p class="checkpoint-save-error" role="alert"></p>
      <div class="modal-actions">
        <button type="button" class="secondary checkpoint-cancel">Cancel</button>
        <button type="button" class="primary checkpoint-resume">Resume training</button>
      </div>
    </section>`, []);
  d.classList.add('checkpoint-dialog');
  const find = selector => d.querySelector(selector);
  const output = find('#current-checkpoint');
  const input = find('#incoming-checkpoint');
  output.value = code;
  find('.checkpoint-place').textContent = destination(preview(current.checkpoint));
  if (current.restartedLegacy) {
    find('.checkpoint-place').append(' · This older quiz uses a different question order. Its code opens the lesson notes.');
  }
  let incoming;
  find('.checkpoint-copy').addEventListener('click', async () => {
    const status = find('.checkpoint-copy-status');
    try {
      await navigator.clipboard.writeText(code);
      status.textContent = 'Code copied.';
    } catch {
      output.focus();
      output.select();
      status.textContent = 'Code selected. Use your device’s Copy command or write it down.';
    }
  });
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    find('#checkpoint-error').textContent = '';
  });
  find('form').addEventListener('submit', event => {
    event.preventDefault();
    try {
      incoming = decodeCheckpoint(input.value);
    } catch (error) {
      input.setAttribute('aria-invalid', 'true');
      find('#checkpoint-error').textContent = error.message;
      input.focus();
      return;
    }
    find('.checkpoint-destination').textContent = destination(preview(incoming));
    const count = incoming.completed.length;
    find('.checkpoint-chapters').textContent = `This code carries ${count} completed ${count === 1 ? 'chapter' : 'chapters'}. You’ll also keep every chapter you’ve completed on this device.`;
    find('.checkpoint-entry').hidden = true;
    find('.checkpoint-preview').hidden = false;
    find('.checkpoint-preview h3').focus();
  });
  find('.checkpoint-cancel').addEventListener('click', () => d.close());
  find('.checkpoint-resume').addEventListener('click', () => {
    try { restore(incoming, () => d.close()); }
    catch { find('.checkpoint-save-error').textContent = 'This browser could not save the checkpoint. Your current training is still open.'; }
  });
}
