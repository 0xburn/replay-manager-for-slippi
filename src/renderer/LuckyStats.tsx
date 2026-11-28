import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  LinearProgress,
  Paper,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import {
  CheckCircleOutline,
  CloudUpload,
  CreateNewFolder,
  Logout,
  Refresh,
} from '@mui/icons-material';
import { LuckySnapshot } from '../common/luckyStats';

const labels = {
  pending: 'Queued',
  uploading: 'Uploading',
  staged: 'Uploaded',
  superseded: 'Replaced',
  blocked: 'Needs attention',
  cancelled: 'Discarded',
};

const analyticsLabels: Record<string, string> = {
  waiting_for_tournament: 'Waiting for tournament finish',
  waiting_for_import: 'Waiting for import',
  processing: 'Processing',
  ready: 'Ready',
  needs_attention: 'Needs attention',
  unavailable: 'Unavailable',
};

export default function LuckyStats({
  snapshot,
  onRefresh,
}: {
  snapshot?: LuckySnapshot;
  onRefresh: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState<string>();
  const [reopen, setReopen] = useState<string>();
  const [confirm, setConfirm] = useState<string>();

  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await onRefresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not update Lucky Stats.',
      );
    } finally {
      setBusy(false);
    }
  };

  const tournaments = Array.from(
    new Set((snapshot?.jobs || []).map((j) => j.tournament)),
  );

  return (
    <Box
      data-companion-uploads
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        px: 3,
        py: 3,
      }}
    >
      <Stack spacing={2.5} sx={{ maxWidth: 820, mx: 'auto' }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={2}
          flexWrap="wrap"
          useFlexGap
        >
          <Box>
            <Typography component="h1" variant="h5">
              Uploads
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              Completed sets upload automatically. Finish a tournament when all
              sets are uploaded.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button
              variant="outlined"
              size="small"
              startIcon={<CreateNewFolder fontSize="small" />}
              disabled={busy || !snapshot?.connected}
              onClick={() => act(() => window.electron.luckyAddFolder())}
            >
              Add set folder
            </Button>
            {snapshot?.connected && (
              <Button
                variant="outlined"
                color="error"
                size="small"
                startIcon={<Logout fontSize="small" />}
                disabled={busy}
                onClick={() => act(() => window.electron.luckyDisconnect())}
              >
                Disconnect
              </Button>
            )}
          </Stack>
        </Stack>

        {(error || snapshot?.error) && (
          <Alert severity="error">{error || snapshot?.error}</Alert>
        )}

        {/* Account & Auto-upload bar */}
        {snapshot?.connected && (
          <Paper variant="outlined" sx={{ px: 2.5, py: 1.75, borderRadius: '14px' }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              justifyContent="space-between"
            >
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Chip
                  size="small"
                  label={
                    snapshot.enabled
                      ? 'Automatic uploads on'
                      : 'Uploads paused'
                  }
                  color={snapshot.enabled ? 'success' : 'warning'}
                  variant="outlined"
                />
                <Typography variant="body2" color="text.secondary">
                  {snapshot.enabled
                    ? 'Sets queue when captured or copied.'
                    : 'Current transfer finishes; new sets are not queued.'}
                </Typography>
              </Stack>
              <FormControlLabel
                sx={{ m: 0, flexShrink: 0 }}
                label="Automatic uploads"
                control={
                  <Switch
                    checked={Boolean(snapshot.enabled)}
                    disabled={busy}
                    onChange={(_, enabled) =>
                      act(() => window.electron.luckyEnable(enabled))
                    }
                  />
                }
              />
            </Stack>
          </Paper>
        )}

        {tournaments.length === 0 ? (
          <Paper
            variant="outlined"
            sx={{
              p: 5,
              borderRadius: '16px',
              textAlign: 'center',
              borderStyle: 'dashed',
              borderColor: 'rgba(255,255,255,0.12)',
            }}
          >
            <CloudUpload
              sx={{ fontSize: 36, color: 'text.secondary', mb: 1.5 }}
            />
            <Typography variant="subtitle1">No tournament uploads yet</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Captured stream sets and copied sets appear here automatically.
            </Typography>
          </Paper>
        ) : (
          tournaments.map((tournament) => {
            const jobs = snapshot!.jobs.filter(
              (j) => j.tournament === tournament,
            );
            const batch = snapshot!.batches.find(
              (b) => b.tournament === tournament,
            );
            const waiting = jobs.some(
              (j) => !['staged', 'superseded', 'cancelled'].includes(j.status),
            );
            return (
              <Paper
                key={tournament}
                variant="outlined"
                sx={{ p: 2.5, borderRadius: '16px' }}
              >
                <Stack spacing={2}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1.5}
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                    justifyContent="space-between"
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="h6" noWrap>
                          {tournament.replace(/^tournament\//, '')}
                        </Typography>
                        {batch && (
                          <Chip
                            size="small"
                            label={
                              !batch.finalized
                                ? 'Collecting'
                                : batch.progress?.finalizedBy === 'automatic'
                                ? 'Finished automatically'
                                : 'Finished'
                            }
                            color={batch.finalized ? 'success' : 'default'}
                            variant="outlined"
                          />
                        )}
                      </Stack>
                      {batch?.progress && (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mt: 0.25 }}
                        >
                          {batch.progress.totalUploadedSets}{' '}
                          {batch.progress.totalUploadedSets === 1
                            ? 'set'
                            : 'sets'}{' '}
                          uploaded
                          {batch.progress.inFlightUploads > 0
                            ? ` · ${batch.progress.inFlightUploads} in progress`
                            : ''}
                          {!batch.finalized
                            ? ` · Auto-finishes after ${batch.progress.autoFinishIdleHours}h idle`
                            : ''}
                        </Typography>
                      )}
                    </Box>

                    {batch && !batch.finalized && (
                      <Button
                        variant="contained"
                        size="small"
                        startIcon={<CheckCircleOutline fontSize="small" />}
                        disabled={
                          busy ||
                          waiting ||
                          batch.finishing ||
                          batch.reopening ||
                          Boolean(batch.progress?.inFlightUploads)
                        }
                        onClick={() => setConfirm(batch.id)}
                      >
                        {batch.finishing
                          ? 'Finishing…'
                          : 'Finish tournament'}
                      </Button>
                    )}
                    {batch?.finalized && (
                      <Button
                        variant="outlined"
                        size="small"
                        disabled={busy || batch.finishing || batch.reopening}
                        onClick={() => setReopen(batch.id)}
                      >
                        {batch.reopening ? 'Reopening…' : 'Reopen uploads'}
                      </Button>
                    )}
                  </Stack>

                  {batch?.error && <Alert severity="error">{batch.error}</Alert>}

                  {batch?.progress?.imports.map((run) => (
                    <Box
                      key={run.importRunId}
                      sx={{
                        p: 1.75,
                        borderRadius: '10px',
                        bgcolor: '#0a0c12',
                        border: '1px solid rgba(255,255,255,0.06)',
                      }}
                    >
                      <Stack spacing={1.25}>
                        <Box>
                          <Stack
                            direction="row"
                            justifyContent="space-between"
                            sx={{ mb: 0.5 }}
                          >
                            <Typography variant="body2">
                              Import: {run.import.phase.replace(/_/g, ' ')}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {run.import.importedSets} sets ·{' '}
                              {run.import.importedGames} games
                            </Typography>
                          </Stack>
                          {run.import.percent !== null && (
                            <LinearProgress
                              aria-label="Import progress"
                              variant="determinate"
                              value={run.import.percent}
                              sx={{ borderRadius: 2 }}
                            />
                          )}
                        </Box>
                        <Box>
                          <Stack
                            direction="row"
                            justifyContent="space-between"
                            sx={{ mb: 0.5 }}
                          >
                            <Typography variant="body2">
                              Advanced analytics:{' '}
                              {analyticsLabels[run.analytics.state] ||
                                'Unknown'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {run.analytics.readySets}/{run.analytics.totalSets}{' '}
                              sets
                            </Typography>
                          </Stack>
                          {run.analytics.percent !== null && (
                            <LinearProgress
                              aria-label="Advanced analytics progress"
                              variant="determinate"
                              value={run.analytics.percent}
                              sx={{ borderRadius: 2 }}
                            />
                          )}
                        </Box>
                        {run.skipped.length > 0 && (
                          <Alert severity="warning">
                            {run.skipped.length} set groups could not be
                            imported. Check the tournament on Lucky Stats.
                          </Alert>
                        )}
                      </Stack>
                    </Box>
                  ))}

                  <Divider />

                  <Stack spacing={1}>
                    {jobs.map((job) => {
                      const totalBytes = job.files.reduce(
                        (sum, f) => sum + f.size,
                        0,
                      );
                      const statusText =
                        job.status === 'staged' &&
                        (batch?.finalized ||
                          batch?.progress?.sets?.some(
                            (set) =>
                              set.uploadId === job.uploadId &&
                              set.status === 'queued',
                          ))
                          ? 'Submitted'
                          : labels[job.status];
                      return (
                        <Box
                          key={job.id}
                          sx={{
                            px: 1.5,
                            py: 1.25,
                            borderRadius: '10px',
                            bgcolor: '#0a0c12',
                            border: '1px solid rgba(255,255,255,0.06)',
                          }}
                        >
                          <Stack spacing={1}>
                            <Stack
                              direction="row"
                              alignItems="center"
                              justifyContent="space-between"
                              spacing={1}
                              flexWrap="wrap"
                              useFlexGap
                            >
                              <Stack
                                direction="row"
                                spacing={1}
                                alignItems="center"
                              >
                                <Typography variant="body2" fontWeight={600}>
                                  Set {job.setId}
                                </Typography>
                                <Chip
                                  size="small"
                                  label={statusText}
                                  color={
                                    job.status === 'blocked'
                                      ? 'error'
                                      : job.status === 'staged'
                                      ? 'success'
                                      : job.status === 'uploading'
                                      ? 'info'
                                      : 'default'
                                  }
                                  variant="outlined"
                                />
                              </Stack>
                              <Stack direction="row" spacing={1}>
                                {job.status === 'blocked' && (
                                  <Button
                                    size="small"
                                    variant="contained"
                                    startIcon={<Refresh fontSize="small" />}
                                    disabled={busy}
                                    onClick={() =>
                                      act(() =>
                                        window.electron.luckyRetry(job.id),
                                      )
                                    }
                                  >
                                    Retry
                                  </Button>
                                )}
                                {['pending', 'blocked'].includes(
                                  job.status,
                                ) && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    color="error"
                                    disabled={busy}
                                    onClick={() => setDiscard(job.id)}
                                  >
                                    Discard
                                  </Button>
                                )}
                              </Stack>
                            </Stack>
                            {job.status === 'uploading' && totalBytes > 0 && (
                              <Box>
                                <LinearProgress
                                  variant="determinate"
                                  value={Math.min(
                                    100,
                                    (job.sentBytes / totalBytes) * 100,
                                  )}
                                  sx={{ borderRadius: 2 }}
                                />
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                >
                                  {(job.sentBytes / 1024 / 1024).toFixed(1)} MiB
                                  sent
                                </Typography>
                              </Box>
                            )}
                            {job.error && (
                              <Alert
                                severity={
                                  job.status === 'pending' ? 'warning' : 'error'
                                }
                              >
                                {job.error}
                              </Alert>
                            )}
                          </Stack>
                        </Box>
                      );
                    })}
                  </Stack>
                </Stack>
              </Paper>
            );
          })
        )}
      </Stack>

      <Dialog open={Boolean(discard)} onClose={() => setDiscard(undefined)}>
        <DialogTitle>Discard pending upload?</DialogTitle>
        <DialogContent>
          Removes the queued copy from this app. Original files stay on disk.
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDiscard(undefined)}>Keep</Button>
          <Button
            color="error"
            variant="contained"
            disabled={busy}
            onClick={() => {
              const id = discard!;
              setDiscard(undefined);
              act(() => window.electron.luckyCancel(id));
            }}
          >
            Discard upload
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(reopen)} onClose={() => setReopen(undefined)}>
        <DialogTitle>Reopen tournament uploads?</DialogTitle>
        <DialogContent>
          Contributors can upload more sets and corrections again. Already
          started processing continues.
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReopen(undefined)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => {
              const id = reopen!;
              setReopen(undefined);
              act(() => window.electron.luckyReopen(id));
            }}
          >
            Reopen uploads
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(undefined)}>
        <DialogTitle>Finish tournament uploads?</DialogTitle>
        <DialogContent>
          Submits all uploaded sets from every contributor for processing. Sets
          still queued on other laptops are not included.
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(undefined)}>Keep uploading</Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => {
              const id = confirm!;
              setConfirm(undefined);
              act(() => window.electron.luckyFinish(id));
            }}
          >
            Finish tournament
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
