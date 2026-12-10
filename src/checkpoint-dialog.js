import {encodeCheckpoint, decodeCheckpoint} from './checkpoint.js';
import {encodeTrainingCode, decodeTrainingCode, isTrainingCode} from './training-code.js';
import {restoreTrainingSnapshot} from './training-snapshot.js';
import {ERAS, LESSONS} from './data.js';
import {quickTotals} from './session.js';

function destination({state, lessonId, session, view, eraTrainer}) {
  const era = ERAS[state.era].short;
  if (view === 'generations') {
    const drill = eraTrainer?.round;
    const position = !drill ? 'Comparison' : drill.index === drill.order.length ? 'Drill results' : `Drill question ${drill.index + 1} of ${drill.order.length}`;
    return `Generation differences · ${position}`;
  }
  const screens = {home:'Overview', library:'Type library', chart:'Matchup chart', progress:'My progress'};
  if (screens[view]) return `${era} · ${screens[view]}`;
  const lesson = LESSONS.find(item => item.id === lessonId);
  if (session) {
    if (session.mode === 'quick') return `${era} · Quick Practice · ${quickTotals(session).answered} answered${session.finalized ? ' · Results' : ''}`;
    const title = session.originalRound ? 'Missed-question retake' : lesson?.title ?? (session.mode === 'focus' ? 'Tricky types' : 'Practice');
    const cursor = session.reviewIndex ?? session.index;
    const position = cursor === session.questions.length ? 'Results' : `Question ${cursor + 1} of ${session.questions.length}`;
    const set = session.dualSet !== undefined ? ` · Dual practice set ${session.dualSet + 1}` :
      session.lessonSet !== undefined ? ` · Set ${session.lessonSet + 1}` : '';
    return `${era} · ${title}${set} · ${position}`;
  }
  const place = lesson?.title ? `${lesson.title} · Lesson notes` : lessonId === 'graduation' ? 'Ground Zero graduation' : view === 'practice' ? 'Practice arena' : 'Ground Zero';
  return `${era} · ${place}`;
}

export function showCheckpointDialog({dialog, current, fullSnapshot, preview, restore, revision, hasActiveQuiz}) {
  const quick = encodeCheckpoint(current.checkpoint);
  const d = dialog('Training checkpoint', `
    <div class="checkpoint-entry">
      <p>Choose a code to take to your other device.</p>
      <section class="checkpoint-ticket">
        <div class="checkpoint-kinds" role="group" aria-label="Choose how much to carry">
          <button type="button" class="secondary" data-code-kind="quick" aria-pressed="true">Quick lesson code</button>
          <button type="button" class="secondary" data-code-kind="full" aria-pressed="false">Full training code</button>
        </div>
        <p class="checkpoint-scope"></p>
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
        <p id="checkpoint-help">Type a quick code or paste a full training code.</p>
        <input id="incoming-checkpoint" autocomplete="off"
          autocapitalize="none" spellcheck="false" aria-describedby="checkpoint-help checkpoint-error">
        <p id="checkpoint-error" role="alert"></p>
        <button type="submit" class="primary">Preview checkpoint</button>
      </form>
    </div>
    <section class="checkpoint-preview" hidden>
      <h3 tabindex="-1">Resume this checkpoint?</h3>
      <p class="checkpoint-destination"></p>
      <p class="checkpoint-chapters"></p>
      <p class="checkpoint-impact"></p>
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
  const copy = find('.checkpoint-copy');
  const status = find('.checkpoint-copy-status');
  let generation = 0;
  async function selectKind(kind) {
    const request = ++generation;
    const full = kind === 'full';
    for (const button of d.querySelectorAll('[data-code-kind]')) {
      button.setAttribute('aria-pressed', String(button.dataset.codeKind === kind));
    }
    find('.checkpoint-scope').textContent = full
      ? 'Copy and paste to carry tricky matchups, XP, reviews and progress in every era, plus your current round and generation drill.'
      : 'Type this code on another device to carry your passed sets and place in this Ground Zero course. Choose Full training code for tricky-match history.';
    output.classList.toggle('set-checkpoint', !full && quick.startsWith('G2-'));
    output.value = '';
    copy.disabled = true;
    status.textContent = full ? 'Preparing code…' : '';
    find('.checkpoint-place').textContent = '';
    try {
      const snapshot = full ? fullSnapshot() : preview(current.checkpoint);
      const code = full ? await encodeTrainingCode(snapshot) : quick;
      if (generation !== request || !d.open) return;
      output.value = code;
      copy.disabled = false;
      status.textContent = '';
      find('.checkpoint-place').textContent = destination(snapshot);
      if (!full && current.restartedLegacy) find('.checkpoint-place').append(' · The quick code opens the lesson notes. The full code carries this quiz.');
    } catch (error) {
      if (generation === request) status.textContent = error.message;
    }
  }
  selectKind('quick');
  for (const button of d.querySelectorAll('[data-code-kind]')) {
    button.addEventListener('click', () => selectKind(button.dataset.codeKind));
  }
  let incoming, previewRevision;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = 'Code copied.';
    } catch {
      output.focus();
      output.select();
      status.textContent = 'Code selected. Use your device’s Copy command.';
    }
  });
  let previewRequest = 0;
  input.addEventListener('input', () => {
    previewRequest++;
    input.removeAttribute('aria-invalid');
    find('#checkpoint-error').textContent = '';
  });
  find('form').addEventListener('submit', async event => {
    event.preventDefault();
    const request = ++previewRequest;
    const full = isTrainingCode(input.value);
    try {
      const decoded = full ? restoreTrainingSnapshot(await decodeTrainingCode(input.value)) : decodeCheckpoint(input.value);
      if (previewRequest !== request || !d.open) return;
      previewRevision = full ? revision() : null;
      incoming = decoded;
      find('.checkpoint-destination').textContent = destination(full ? decoded : preview(decoded));
    } catch (error) {
      if (previewRequest !== request || !d.open) return;
      input.setAttribute('aria-invalid', 'true');
      find('#checkpoint-error').textContent = error.message;
      input.focus();
      return;
    }
    if (full) {
      const count = Object.values(incoming.state.eras).reduce((n, b) => n + Object.keys(b.records).length, 0);
      find('.checkpoint-chapters').textContent = `All three eras · ${count} recorded matchup${count === 1 ? '' : 's'}, including tricky-match history.`;
      find('.checkpoint-impact').textContent = 'Resuming replaces the training history on this device across all three eras and the round and generation drill in this tab. Copy your current full code first to keep both saves.';
    } else {
      const core = incoming.completed.reduce((count,id) => count + (incoming.lessonSets?.[id] ?? 1), 0);
      const count = core + (incoming.dualSets ?? 0);
      find('.checkpoint-chapters').textContent = `This code carries ${count} passed Ground Zero ${count === 1 ? 'set' : 'sets'}. Sets you’ve already passed on this device stay saved.`;
      find('.checkpoint-impact').textContent = hasActiveQuiz ? 'Resuming will replace the quiz open in this tab. Your recorded practice history stays saved.' : '';
    }
    find('.checkpoint-entry').hidden = true;
    find('.checkpoint-preview').hidden = false;
    find('.checkpoint-preview h3').focus();
  });
  find('.checkpoint-cancel').addEventListener('click', () => d.close());
  find('.checkpoint-resume').addEventListener('click', () => {
    try {
      if (incoming.version === 2 && revision() !== previewRevision) {
        find('.checkpoint-save-error').textContent = 'Training changed on this device since the preview. Cancel and preview the code again.';
        return;
      }
      restore(incoming, () => d.close());
    }
    catch { find('.checkpoint-save-error').textContent = 'This browser could not save the checkpoint. Your current training is still open.'; }
  });
}
