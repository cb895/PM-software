import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
  PageHeader, Button, Badge, Table, Th, Td, EmptyState, LoadingState, Modal, StatCard,
} from '../../components/ui/UI';
import RecordForm from '../../components/ui/RecordForm';
import '../../components/ui/RecordForm.css';
import { formatDate } from '../../utils/format';
import { apiError } from '../../utils/errors';

/* ---------------------------------------------------------------
   Labels
   --------------------------------------------------------------- */
const STUDY_TYPES = [
  ['limit_of_detection', 'Limit of detection'],
  ['analytical_specificity', 'Analytical specificity'],
  ['cross_reactivity', 'Cross-reactivity'],
  ['repeatability', 'Repeatability'],
  ['reproducibility', 'Reproducibility'],
  ['interference', 'Interference'],
  ['stability', 'Stability'],
  ['diagnostic_performance', 'Diagnostic sensitivity / specificity'],
  ['field_trial', 'Field trial'],
  ['usability', 'Usability / reader'],
  ['other', 'Other'],
];
const STUDY_STATUSES = [
  ['planned', 'Planned', 'muted'],
  ['protocol_draft', 'Protocol draft', 'info'],
  ['protocol_approved', 'Protocol approved', 'info'],
  ['in_progress', 'In progress', 'accent'],
  ['data_review', 'Data review', 'warning'],
  ['complete', 'Complete', 'success'],
  ['cancelled', 'Cancelled', 'muted'],
];
const LOT_STATUSES = [
  ['in_production', 'In production', 'muted'],
  ['qc_testing', 'QC testing', 'warning'],
  ['on_hold', 'On hold', 'danger'],
  ['released', 'Released', 'success'],
  ['rejected', 'Rejected', 'danger'],
];
const LOT_TYPES = [['pilot', 'Pilot'], ['validation', 'Validation'], ['commercial', 'Commercial']];
const SUB_STATUSES = [
  ['planning', 'Planning', 'muted'],
  ['drafting', 'Drafting', 'info'],
  ['submitted', 'Submitted', 'accent'],
  ['under_review', 'Under review', 'accent'],
  ['info_requested', 'Info requested', 'warning'],
  ['approved', 'Approved', 'success'],
  ['rejected', 'Rejected', 'danger'],
  ['withdrawn', 'Withdrawn', 'muted'],
];

const opts = list => list.map(([value, label]) => ({ value, label }));
const labelOf = (list, v) => (list.find(x => x[0] === v) || [v, v])[1];

function StatusBadge({ list, value }) {
  const row = list.find(x => x[0] === value);
  return <Badge variant={row?.[2] || 'muted'}>{row?.[1] || value}</Badge>;
}

function OutcomeBadge({ outcome }) {
  if (!outcome) return <span className="text-muted">—</span>;
  const v = { pass: 'success', fail: 'danger', inconclusive: 'warning' }[outcome];
  return <Badge variant={v}>{outcome}</Badge>;
}

/* ---------------------------------------------------------------
   Data hooks
   --------------------------------------------------------------- */
function useLookups() {
  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api.get('/projects').then(r => r.data),
  });
  const { data: users = [] } = useQuery({
    queryKey: ['users-active'],
    queryFn: () => api.get('/auth/users').then(r => r.data),
  });
  return {
    projects,
    projectOpts: projects.filter(p => p.is_active).map(p => ({ value: String(p.id), label: `${p.code} — ${p.name}` })),
    userOpts: users.filter(u => u.role !== 'intern').map(u => ({ value: String(u.id), label: u.full_name })),
  };
}

function useSave(key, successMsg) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ method, url, body }) => api[method](url, body),
    onSuccess: res => {
      toast.success(res.data?.message || successMsg);
      qc.invalidateQueries({ queryKey: [key] });
      qc.invalidateQueries({ queryKey: ['validation-summary'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
    onError: err => toast.error(apiError(err)),
  });
}

/* ---------------------------------------------------------------
   Page
   --------------------------------------------------------------- */
export default function ValidationPage() {
  const [tab, setTab] = useState('studies');
  const [projectId, setProjectId] = useState('');
  const lookups = useLookups();

  const { data: summary } = useQuery({
    queryKey: ['validation-summary', projectId],
    queryFn: () => api.get('/validation/summary', { params: { project_id: projectId || undefined } }).then(r => r.data),
  });

  const tabs = [
    { id: 'studies', label: 'Validation studies' },
    { id: 'lots', label: 'Lot release' },
    { id: 'submissions', label: 'Regulatory submissions' },
  ];

  return (
    <div>
      <PageHeader
        title="Validation & release"
        subtitle="Validation studies, QC lot release and regulatory submissions"
      />

      <div className="stats-row">
        <StatCard
          label="Studies passed"
          value={`${summary?.studies.passed ?? 0} / ${summary?.studies.total ?? 0}`}
          sub={summary?.studies.failed ? `${summary.studies.failed} failed` : undefined}
          accent
        />
        <StatCard
          label="Awaiting QM review"
          value={summary?.studies.awaiting_review ?? 0}
          warning={summary?.studies.awaiting_review > 0}
        />
        <StatCard
          label="Overdue studies"
          value={summary?.studies.overdue ?? 0}
          danger={summary?.studies.overdue > 0}
        />
        <StatCard
          label="Lots released"
          value={summary?.lots.released ?? 0}
          sub={summary?.lots.in_qc ? `${summary.lots.in_qc} in QC` : undefined}
        />
        <StatCard
          label="Submissions approved"
          value={`${summary?.submissions.approved ?? 0} / ${summary?.submissions.total ?? 0}`}
          warning={summary?.submissions.info_requested > 0}
          sub={summary?.submissions.info_requested ? `${summary.submissions.info_requested} need info` : undefined}
        />
      </div>

      <div className="record-tabs">
        {tabs.map(t => (
          <button key={t.id} type="button"
            className={`record-tab ${tab === t.id ? 'record-tab--active' : ''}`}
            onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="record-toolbar">
        <div className="field">
          <select className="field-input" value={projectId} onChange={e => setProjectId(e.target.value)}
            aria-label="Filter by project">
            <option value="">All projects</option>
            {lookups.projects.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
          </select>
        </div>
      </div>

      {tab === 'studies' && <Studies projectId={projectId} lookups={lookups} />}
      {tab === 'lots' && <Lots projectId={projectId} lookups={lookups} />}
      {tab === 'submissions' && <Submissions projectId={projectId} lookups={lookups} />}
    </div>
  );
}

/* ---------------------------------------------------------------
   Studies
   --------------------------------------------------------------- */
function studyFields(lookups, editing) {
  const f = [];
  if (!editing) {
    f.push(
      { name: 'project_id', label: 'Project', type: 'select', options: lookups.projectOpts, required: true, numeric: true },
      { name: 'study_code', label: 'Study code', required: true, placeholder: 'e.g. TB-VAL-001' },
    );
  }
  f.push(
    { name: 'title', label: 'Title', required: true, full: true },
    { name: 'study_type', label: 'Study type', type: 'select', options: opts(STUDY_TYPES), required: true, default: 'other' },
    { name: 'protocol_ref', label: 'Protocol reference', placeholder: 'Doc no. / version' },
    { name: 'owner_id', label: 'Study owner', type: 'select', options: lookups.userOpts, numeric: true },
    { name: 'sample_size', label: 'Sample size', type: 'number', min: 0, step: 1 },
    { name: 'planned_start', label: 'Planned start', type: 'date' },
    { name: 'planned_end', label: 'Planned end', type: 'date' },
  );
  if (editing) {
    f.push(
      { name: 'status', label: 'Status', type: 'select', required: true,
        options: opts(STUDY_STATUSES.filter(s => s[0] !== 'complete')),
        hint: 'Set to "Data review" to send to QM for approval.' },
      { name: 'actual_start', label: 'Actual start', type: 'date' },
      { name: 'actual_end', label: 'Actual end', type: 'date' },
    );
  }
  f.push({ name: 'acceptance_criteria', label: 'Acceptance criteria', type: 'textarea' });
  if (editing) f.push({ name: 'result_summary', label: 'Result summary', type: 'textarea', hint: 'Required before QM approval.' });
  f.push({ name: 'notes', label: 'Notes', type: 'textarea' });
  return f;
}

function Studies({ projectId, lookups }) {
  const { hasRole } = useAuth();
  const canEdit = hasRole('ops_manager', 'ceo', 'qm_director');
  const isQM = hasRole('qm_director');
  const [modal, setModal] = useState(null); // {mode:'new'|'edit'|'view'|'approve', row}
  const save = useSave('validation-studies', 'Saved.');

  const { data: rows, isLoading } = useQuery({
    queryKey: ['validation-studies', projectId],
    queryFn: () => api.get('/validation/studies', { params: { project_id: projectId || undefined } }).then(r => r.data),
  });

  const close = () => setModal(null);
  const submit = (req) => save.mutate(req, { onSuccess: close });

  return (
    <>
      <div className="record-toolbar">
        <span className="record-toolbar-spacer" />
        {canEdit && <Button onClick={() => setModal({ mode: 'new' })}>+ New study</Button>}
      </div>

      {isLoading ? <LoadingState /> : !rows?.length ? (
        <EmptyState title="No validation studies yet"
          description="Track each analytical and diagnostic study from protocol through QM approval." />
      ) : (
        <Table>
          <thead><tr>
            <Th>Study</Th><Th>Type</Th><Th>Owner</Th><Th>Planned</Th><Th>Status</Th><Th>Outcome</Th><Th />
          </tr></thead>
          <tbody>
            {rows.map(s => (
              <tr key={s.id}>
                <Td>
                  <button type="button" className="link-btn" onClick={() => setModal({ mode: 'view', row: s })}>
                    <strong>{s.study_code}</strong>
                  </button>
                  <span className="record-sub">{s.title} · {s.project_code}</span>
                </Td>
                <Td>{labelOf(STUDY_TYPES, s.study_type)}</Td>
                <Td>{s.owner_name || '—'}</Td>
                <Td>
                  <span className={s.is_overdue ? 'record-overdue' : ''}>
                    {formatDate(s.planned_start)} → {formatDate(s.planned_end)}
                  </span>
                </Td>
                <Td><StatusBadge list={STUDY_STATUSES} value={s.status} /></Td>
                <Td><OutcomeBadge outcome={s.outcome} /></Td>
                <Td>
                  <div className="record-actions">
                    {canEdit && !s.approved_at && (
                      <Button size="sm" variant="ghost" onClick={() => setModal({ mode: 'edit', row: s })}>Edit</Button>
                    )}
                    {isQM && s.status === 'data_review' && (
                      <Button size="sm" variant="secondary" onClick={() => setModal({ mode: 'approve', row: s })}>Approve</Button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal open={modal?.mode === 'new'} onClose={close} title="New validation study" size="lg">
        {modal?.mode === 'new' && (
          <RecordForm
            fields={studyFields(lookups, false)}
            initial={{ project_id: projectId }}
            loading={save.isPending}
            submitLabel="Create study"
            onCancel={close}
            onSubmit={body => submit({ method: 'post', url: '/validation/studies', body })}
          />
        )}
      </Modal>

      <Modal open={modal?.mode === 'edit'} onClose={close} title={`Edit ${modal?.row?.study_code || ''}`} size="lg">
        {modal?.mode === 'edit' && (
          <RecordForm
            fields={studyFields(lookups, true)}
            initial={modal.row}
            onlyChanged
            loading={save.isPending}
            onCancel={close}
            onSubmit={body => submit({ method: 'patch', url: `/validation/studies/${modal.row.id}`, body })}
          />
        )}
      </Modal>

      <Modal open={modal?.mode === 'approve'} onClose={close} title={`QM approval — ${modal?.row?.study_code || ''}`}>
        {modal?.mode === 'approve' && (
          <>
            <dl className="record-detail">
              <dt>Acceptance criteria</dt><dd>{modal.row.acceptance_criteria || '—'}</dd>
              <dt>Result summary</dt><dd>{modal.row.result_summary || '—'}</dd>
            </dl>
            <RecordForm
              fields={[
                { name: 'outcome', label: 'Outcome', type: 'select', required: true,
                  options: [{ value: 'pass', label: 'Pass' }, { value: 'fail', label: 'Fail' }, { value: 'inconclusive', label: 'Inconclusive' }] },
                { name: 'notes', label: 'Approval notes', type: 'textarea' },
              ]}
              loading={save.isPending}
              submitLabel="Sign off study"
              onCancel={close}
              onSubmit={body => submit({ method: 'post', url: `/validation/studies/${modal.row.id}/approve`, body })}
            />
          </>
        )}
      </Modal>

      <Modal open={modal?.mode === 'view'} onClose={close} title={modal?.row ? `${modal.row.study_code} — ${modal.row.title}` : ''} size="lg">
        {modal?.mode === 'view' && (
          <dl className="record-detail">
            <dt>Project</dt><dd>{modal.row.project_code} — {modal.row.project_name}</dd>
            <dt>Type</dt><dd>{labelOf(STUDY_TYPES, modal.row.study_type)}</dd>
            <dt>Protocol</dt><dd>{modal.row.protocol_ref || '—'}</dd>
            <dt>Owner</dt><dd>{modal.row.owner_name || '—'}</dd>
            <dt>Sample size</dt><dd>{modal.row.sample_size ?? '—'}</dd>
            <dt>Planned</dt><dd>{formatDate(modal.row.planned_start)} → {formatDate(modal.row.planned_end)}</dd>
            <dt>Actual</dt><dd>{formatDate(modal.row.actual_start)} → {formatDate(modal.row.actual_end)}</dd>
            <dt>Status</dt><dd><StatusBadge list={STUDY_STATUSES} value={modal.row.status} /></dd>
            <dt>Outcome</dt><dd><OutcomeBadge outcome={modal.row.outcome} /></dd>
            <dt>Acceptance criteria</dt><dd>{modal.row.acceptance_criteria || '—'}</dd>
            <dt>Result summary</dt><dd>{modal.row.result_summary || '—'}</dd>
            <dt>QM approval</dt>
            <dd>{modal.row.approved_at ? `${modal.row.approved_by_name}, ${formatDate(modal.row.approved_at)}` : 'Not yet approved'}</dd>
            <dt>Notes</dt><dd>{modal.row.notes || '—'}</dd>
          </dl>
        )}
      </Modal>
    </>
  );
}

/* ---------------------------------------------------------------
   Lots
   --------------------------------------------------------------- */
function lotFields(lookups, editing) {
  const f = [];
  if (!editing) {
    f.push(
      { name: 'project_id', label: 'Project', type: 'select', options: lookups.projectOpts, required: true, numeric: true },
      { name: 'lot_number', label: 'Lot number', required: true },
    );
  }
  f.push(
    { name: 'product_name', label: 'Product', required: true },
    { name: 'lot_type', label: 'Lot type', type: 'select', options: opts(LOT_TYPES), required: true, default: 'pilot' },
    { name: 'manufacture_date', label: 'Manufactured', type: 'date' },
    { name: 'expiry_date', label: 'Expiry', type: 'date' },
    { name: 'quantity', label: 'Quantity', type: 'number', min: 0, step: 1 },
    { name: 'unit', label: 'Unit', default: 'tests' },
  );
  if (editing) {
    f.push(
      { name: 'status', label: 'Status', type: 'select', required: true,
        options: opts(LOT_STATUSES.filter(s => !['released', 'rejected'].includes(s[0]))),
        hint: 'Move to "QC testing" to notify QM.' },
      { name: 'qc_result_summary', label: 'QC results', type: 'textarea', hint: 'Required before release.' },
    );
  }
  f.push({ name: 'notes', label: 'Notes', type: 'textarea' });
  return f;
}

function Lots({ projectId, lookups }) {
  const { hasRole } = useAuth();
  const canEdit = hasRole('ops_manager', 'ceo', 'qm_director');
  const isQM = hasRole('qm_director');
  const [modal, setModal] = useState(null);
  const save = useSave('validation-lots', 'Saved.');

  const { data: rows, isLoading } = useQuery({
    queryKey: ['validation-lots', projectId],
    queryFn: () => api.get('/validation/lots', { params: { project_id: projectId || undefined } }).then(r => r.data),
  });
  const close = () => setModal(null);
  const submit = req => save.mutate(req, { onSuccess: close });
  const locked = l => ['released', 'rejected'].includes(l.status);

  return (
    <>
      <div className="record-toolbar">
        <span className="record-toolbar-spacer" />
        {canEdit && <Button onClick={() => setModal({ mode: 'new' })}>+ New lot</Button>}
      </div>

      {isLoading ? <LoadingState /> : !rows?.length ? (
        <EmptyState title="No lots yet" description="Add pilot, validation and commercial lots and release them through QC." />
      ) : (
        <Table>
          <thead><tr>
            <Th>Lot</Th><Th>Type</Th><Th>Made / expires</Th><Th>Qty</Th><Th>Status</Th><Th>Decision</Th><Th />
          </tr></thead>
          <tbody>
            {rows.map(l => (
              <tr key={l.id}>
                <Td><strong>{l.lot_number}</strong><span className="record-sub">{l.product_name} · {l.project_code}</span></Td>
                <Td>{labelOf(LOT_TYPES, l.lot_type)}</Td>
                <Td>{formatDate(l.manufacture_date)} / {formatDate(l.expiry_date)}</Td>
                <Td>{l.quantity != null ? `${l.quantity} ${l.unit || ''}` : '—'}</Td>
                <Td><StatusBadge list={LOT_STATUSES} value={l.status} /></Td>
                <Td>
                  {l.decision_at
                    ? <span>{l.decision_by_name}<span className="record-sub">{formatDate(l.decision_at)}{l.decision_notes ? ` · ${l.decision_notes}` : ''}</span></span>
                    : '—'}
                </Td>
                <Td>
                  <div className="record-actions">
                    {canEdit && !locked(l) && (
                      <Button size="sm" variant="ghost" onClick={() => setModal({ mode: 'edit', row: l })}>Edit</Button>
                    )}
                    {isQM && ['qc_testing', 'on_hold'].includes(l.status) && (
                      <Button size="sm" variant="secondary" onClick={() => setModal({ mode: 'decide', row: l })}>Release / reject</Button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal open={modal?.mode === 'new'} onClose={close} title="New lot" size="lg">
        {modal?.mode === 'new' && (
          <RecordForm fields={lotFields(lookups, false)} initial={{ project_id: projectId }}
            loading={save.isPending} submitLabel="Create lot" onCancel={close}
            onSubmit={body => submit({ method: 'post', url: '/validation/lots', body })} />
        )}
      </Modal>
      <Modal open={modal?.mode === 'edit'} onClose={close} title={`Edit lot ${modal?.row?.lot_number || ''}`} size="lg">
        {modal?.mode === 'edit' && (
          <RecordForm fields={lotFields(lookups, true)} initial={modal.row} onlyChanged
            loading={save.isPending} onCancel={close}
            onSubmit={body => submit({ method: 'patch', url: `/validation/lots/${modal.row.id}`, body })} />
        )}
      </Modal>
      <Modal open={modal?.mode === 'decide'} onClose={close} title={`QM decision — lot ${modal?.row?.lot_number || ''}`}>
        {modal?.mode === 'decide' && (
          <>
            <dl className="record-detail">
              <dt>QC results</dt><dd>{modal.row.qc_result_summary || '— (record QC results before releasing)'}</dd>
            </dl>
            <RecordForm
              fields={[
                { name: 'decision', label: 'Decision', type: 'select', required: true,
                  options: [{ value: 'released', label: 'Release lot' }, { value: 'rejected', label: 'Reject lot' }] },
                { name: 'notes', label: 'Notes', type: 'textarea', hint: 'Required when rejecting.' },
              ]}
              loading={save.isPending} submitLabel="Record decision" onCancel={close}
              onSubmit={body => submit({ method: 'post', url: `/validation/lots/${modal.row.id}/decision`, body })}
            />
          </>
        )}
      </Modal>
    </>
  );
}

/* ---------------------------------------------------------------
   Regulatory submissions
   --------------------------------------------------------------- */
function subFields(lookups, editing) {
  const f = [];
  if (!editing) f.push({ name: 'project_id', label: 'Project', type: 'select', options: lookups.projectOpts, required: true, numeric: true });
  f.push(
    { name: 'title', label: 'Title', required: true, full: !editing ? false : true },
    { name: 'agency', label: 'Agency', required: true, placeholder: 'e.g. APHA, Defra, WOAH' },
    { name: 'submission_type', label: 'Submission type', placeholder: 'e.g. approval dossier' },
    { name: 'reference_number', label: 'Reference number' },
    { name: 'owner_id', label: 'Owner', type: 'select', options: lookups.userOpts, numeric: true },
    { name: 'status', label: 'Status', type: 'select', options: opts(SUB_STATUSES), required: true, default: 'planning' },
    { name: 'target_date', label: 'Target submission date', type: 'date' },
  );
  if (editing) {
    f.push(
      { name: 'submitted_date', label: 'Submitted', type: 'date' },
      { name: 'decision_date', label: 'Decision', type: 'date' },
    );
  }
  f.push({ name: 'notes', label: 'Notes', type: 'textarea' });
  return f;
}

function Submissions({ projectId, lookups }) {
  const { hasRole } = useAuth();
  const canEdit = hasRole('ops_manager', 'ceo', 'qm_director');
  const [modal, setModal] = useState(null);
  const save = useSave('validation-submissions', 'Saved.');
  const { data: rows, isLoading } = useQuery({
    queryKey: ['validation-submissions', projectId],
    queryFn: () => api.get('/validation/submissions', { params: { project_id: projectId || undefined } }).then(r => r.data),
  });
  const close = () => setModal(null);
  const submit = req => save.mutate(req, { onSuccess: close });

  const fieldsNew = useMemo(() => subFields(lookups, false), [lookups]);

  return (
    <>
      <div className="record-toolbar">
        <span className="record-toolbar-spacer" />
        {canEdit && <Button onClick={() => setModal({ mode: 'new' })}>+ New submission</Button>}
      </div>
      {isLoading ? <LoadingState /> : !rows?.length ? (
        <EmptyState title="No regulatory submissions yet" description="Track approvals and permissions from planning through decision." />
      ) : (
        <Table>
          <thead><tr>
            <Th>Submission</Th><Th>Agency</Th><Th>Owner</Th><Th>Target</Th><Th>Submitted</Th><Th>Status</Th><Th />
          </tr></thead>
          <tbody>
            {rows.map(s => (
              <tr key={s.id}>
                <Td><strong>{s.title}</strong><span className="record-sub">{[s.submission_type, s.reference_number, s.project_code].filter(Boolean).join(' · ')}</span></Td>
                <Td>{s.agency}</Td>
                <Td>{s.owner_name || '—'}</Td>
                <Td><span className={s.is_overdue ? 'record-overdue' : ''}>{formatDate(s.target_date)}</span></Td>
                <Td>{formatDate(s.submitted_date)}</Td>
                <Td><StatusBadge list={SUB_STATUSES} value={s.status} /></Td>
                <Td>
                  <div className="record-actions">
                    {canEdit && <Button size="sm" variant="ghost" onClick={() => setModal({ mode: 'edit', row: s })}>Edit</Button>}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Modal open={modal?.mode === 'new'} onClose={close} title="New regulatory submission" size="lg">
        {modal?.mode === 'new' && (
          <RecordForm fields={fieldsNew} initial={{ project_id: projectId }}
            loading={save.isPending} submitLabel="Add submission" onCancel={close}
            onSubmit={body => submit({ method: 'post', url: '/validation/submissions', body })} />
        )}
      </Modal>
      <Modal open={modal?.mode === 'edit'} onClose={close} title="Edit submission" size="lg">
        {modal?.mode === 'edit' && (
          <RecordForm fields={subFields(lookups, true)} initial={modal.row} onlyChanged
            loading={save.isPending} onCancel={close}
            onSubmit={body => submit({ method: 'patch', url: `/validation/submissions/${modal.row.id}`, body })} />
        )}
      </Modal>
    </>
  );
}
