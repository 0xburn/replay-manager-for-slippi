import StartggAccount from './StartggAccount';
import {
  CloudDownload,
  ContentCopy,
  Settings as SettingsIcon,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogActions,
  DialogContentText,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  InputLabel,
  Link,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { lt, valid } from 'semver';
import LabeledCheckbox from './LabeledCheckbox';
import LuckyStatsUploadSettings from './LuckyStatsUploadSettings';
import {
  AdminedTournament,
  CopyHostFormat,
  EnforcerSetting,
  Mode,
} from '../common/types';

function LabeledRadioButton({ label, value }: { label: string; value: Mode }) {
  return (
    <FormControlLabel
      disableTypography
      label={label}
      labelPlacement="end"
      value={value}
      control={<Radio size="small" />}
      sx={{ typography: 'body2', mr: 2 }}
    />
  );
}

export default function Settings({
  appVersion,
  latestAppVersion,
  mode,
  setMode,
  enforcerSetting,
  setEnforcerSetting,
  vlerkMode,
  setVlerkMode,
  guidedMode,
  setGuidedMode,
  smuggleCostumeIndex,
  setSmuggleCostumeIndex,
  useLAN,
  setUseLAN,
  fileNameFormat,
  setFileNameFormat,
  folderNameFormat,
  setFolderNameFormat,
  hideCopyButton,
  setHideCopyButton,
  setAdminedTournaments,
  setGettingAdminedTournaments,
  showErrorDialog,
  enforcerVersion,
  hostFormat,
}: {
  appVersion: string;
  latestAppVersion: string;
  mode: Mode;
  setMode: (mode: Mode) => void;
  enforcerSetting: EnforcerSetting;
  setEnforcerSetting: (enforcerSetting: EnforcerSetting) => void;
  vlerkMode: boolean;
  setVlerkMode: (vlerkMode: boolean) => void;
  guidedMode: boolean;
  setGuidedMode: (guidedMode: boolean) => void;
  smuggleCostumeIndex: boolean;
  setSmuggleCostumeIndex: (smuggleCostumeIndex: boolean) => void;
  useLAN: boolean;
  setUseLAN: (useLAN: boolean) => void;
  fileNameFormat: string;
  setFileNameFormat: (fileNameFormat: string) => void;
  folderNameFormat: string;
  setFolderNameFormat: (folderNameFormat: string) => void;
  hideCopyButton: boolean;
  setHideCopyButton: (hideCopyButton: boolean) => void;
  setAdminedTournaments: (tournaments: AdminedTournament[]) => void;
  setGettingAdminedTournaments: (gettingAdminedTournaments: boolean) => void;
  showErrorDialog: (errors: string[]) => void;
  enforcerVersion: string;
  hostFormat: CopyHostFormat;
}) {
  const [parryggApiKey, setParryggApiKey] = useState('');
  useEffect(() => {
    (async () => {
      const parryggKeyPromise = window.electron.getParryggKey();
      setParryggApiKey(await parryggKeyPromise);
    })();
  }, []);

  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shouldGetTournaments, setShouldGetTournaments] = useState(false);

  const needUpdate = useMemo(
    () =>
      valid(appVersion) &&
      valid(latestAppVersion) &&
      lt(appVersion, latestAppVersion),
    [appVersion, latestAppVersion],
  );
  const [trashDir, setTrashDir] = useState('');
  useEffect(() => {
    (async () => {
      const trashDirPromise = window.electron.getTrashDir();
      setTrashDir(await trashDirPromise);
    })();
  }, []);

  const [choosingTrashDir, setChoosingTrashDir] = useState(false);

  const closeSettings = async () => {
    try {
      await Promise.all([
        window.electron.setParryggKey(parryggApiKey),
        window.electron.setFileNameFormat(fileNameFormat),
        window.electron.setFolderNameFormat(folderNameFormat),
      ]);
    } catch (e: any) {
      showErrorDialog([e instanceof Error ? e.message : e]);
    }
    setOpen(false);
    if (shouldGetTournaments) {
      setAdminedTournaments([]);
      if (mode === Mode.STARTGG || (mode === Mode.PARRYGG && parryggApiKey)) {
        try {
          setGettingAdminedTournaments(true);
          setAdminedTournaments(await window.electron.getTournaments());
        } catch (e: any) {
          showErrorDialog([e instanceof Error ? e.message : e]);
        } finally {
          setGettingAdminedTournaments(false);
          setShouldGetTournaments(false);
        }
      } else {
        setShouldGetTournaments(false);
      }
    }
  };

  return (
    <>
      <Tooltip arrow title="Settings">
        <IconButton
          aria-label="Settings"
          onClick={() => setOpen(true)}
          size="small"
          sx={{
            width: 34,
            height: 34,
            bgcolor: '#131722',
            color: '#9aa1b7',
            border: '1px solid rgba(255,255,255,0.1)',
            '&:hover': {
              bgcolor: '#1b2030',
              color: '#eef0f6',
              borderColor: 'rgba(52,211,153,0.4)',
            },
          }}
        >
          <SettingsIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Dialog fullWidth maxWidth="sm" open={open} onClose={closeSettings}>
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            borderBottom: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <span>Settings</span>
          <Chip
            size="small"
            variant="outlined"
            label={`Lucky Stats Live ${appVersion}`}
            sx={{ color: 'text.secondary', borderColor: 'rgba(255,255,255,0.12)' }}
          />
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            {needUpdate && (
              <Alert
                severity="warning"
                action={
                  <Button
                    endIcon={<CloudDownload />}
                    variant="contained"
                    size="small"
                    onClick={() => {
                      window.electron.update();
                    }}
                  >
                    Quit and download
                  </Button>
                }
              >
                Update available! Version {latestAppVersion}
              </Alert>
            )}

            {open && <LuckyStatsUploadSettings />}

            <Divider />

            <Stack spacing={1.5}>
              <FormControl>
                <FormLabel
                  id="mode-radio-group-label"
                  sx={{ fontSize: 12, fontWeight: 650, mb: 0.5 }}
                >
                  Bracket source
                </FormLabel>
                <RadioGroup
                  aria-labelledby="mode-radio-group-label"
                  name="mode-radio-group"
                  row
                  value={mode}
                  onChange={async (event: ChangeEvent<HTMLInputElement>) => {
                    const newMode = event.target.value as Mode;
                    await window.electron.setMode(newMode);
                    setMode(newMode);
                    setShouldGetTournaments(true);
                  }}
                >
                  <LabeledRadioButton label="start.gg" value={Mode.STARTGG} />
                  <LabeledRadioButton label="parry.gg" value={Mode.PARRYGG} />
                  <LabeledRadioButton
                    label="Offline Mode"
                    value={Mode.OFFLINE_MODE}
                  />
                  <LabeledRadioButton label="Manual" value={Mode.MANUAL} />
                </RadioGroup>
              </FormControl>

              {mode === Mode.STARTGG && (
                <StartggAccount
                  onRefresh={() => setShouldGetTournaments(true)}
                />
              )}

              {mode === Mode.PARRYGG && (
                <Stack spacing={1}>
                  <DialogContentText variant="body2">
                    Get your API key from{' '}
                    <Link
                      href="https://parry.gg"
                      target="_blank"
                      rel="noreferrer"
                    >
                      parry.gg
                    </Link>
                    .
                  </DialogContentText>
                  <Stack alignItems="center" direction="row" spacing={1}>
                    <TextField
                      fullWidth
                      label="parry.gg API key"
                      onChange={(event) => {
                        setParryggApiKey(event.target.value);
                        setShouldGetTournaments(true);
                      }}
                      size="small"
                      type="password"
                      value={parryggApiKey}
                    />
                    <Button
                      disabled={copied || !parryggApiKey}
                      size="small"
                      endIcon={copied ? undefined : <ContentCopy />}
                      onClick={async () => {
                        await window.electron.copyToClipboard(parryggApiKey);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 3000);
                      }}
                      variant="outlined"
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  </Stack>
                </Stack>
              )}
            </Stack>

            <Divider />

            <Stack spacing={1}>
              <Typography
                variant="subtitle2"
                color="text.secondary"
                sx={{ textTransform: 'uppercase', letterSpacing: '.06em' }}
              >
                Reporter &amp; Advanced
              </Typography>
              <LabeledCheckbox
                checked={guidedMode}
                label="Use walkthrough mode"
                labelPlacement="end"
                set={async (checked) => {
                  await window.electron.setGuidedMode(checked);
                  setGuidedMode(checked);
                }}
              />
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                spacing={1}
              >
                <LabeledCheckbox
                  checked={trashDir.length > 0}
                  disabled={!trashDir}
                  label={
                    trashDir
                      ? 'Using trash folder:'
                      : 'Deleting game data permanently'
                  }
                  labelPlacement="end"
                  set={async (checked) => {
                    if (!checked) {
                      await window.electron.clearTrashDir();
                      setTrashDir('');
                    }
                  }}
                  style={{ flexShrink: 0 }}
                />
                {trashDir ? (
                  <Typography
                    overflow="hidden"
                    textAlign="left"
                    textOverflow="ellipsis"
                    style={{ direction: 'rtl', opacity: '0.6' }}
                    variant="caption"
                    whiteSpace="nowrap"
                  >
                    {trashDir}
                  </Typography>
                ) : (
                  <Button
                    size="small"
                    disabled={choosingTrashDir}
                    endIcon={
                      choosingTrashDir ? (
                        <CircularProgress size={16} />
                      ) : undefined
                    }
                    onClick={async () => {
                      setChoosingTrashDir(true);
                      try {
                        setTrashDir(await window.electron.chooseTrashDir());
                      } catch {
                        // ignore
                      } finally {
                        setChoosingTrashDir(false);
                      }
                    }}
                    variant="outlined"
                  >
                    Set trash folder
                  </Button>
                )}
              </Stack>
              <LabeledCheckbox
                checked={vlerkMode}
                label={
                  <span>
                    Use &quot;Vlerk mode&quot; for post-tournament reporting (
                    <Link
                      href="https://github.com/jmlee337/replay-manager-for-slippi/blob/2.7.1/src/docs/vlerk.md"
                      target="_blank"
                      rel="noreferrer"
                    >
                      docs
                    </Link>
                    )
                  </span>
                }
                labelPlacement="end"
                set={async (checked) => {
                  await window.electron.setVlerkMode(checked);
                  setVlerkMode(checked);
                }}
              />
              <LabeledCheckbox
                checked={useLAN}
                label="Use LAN copy"
                labelPlacement="end"
                set={async (checked) => {
                  await window.electron.setUseLAN(checked);
                  setUseLAN(checked);
                }}
              />
              {(mode === Mode.STARTGG || mode === Mode.OFFLINE_MODE) && (
                <LabeledCheckbox
                  disabled={hostFormat.smuggleCostumeIndex !== undefined}
                  checked={smuggleCostumeIndex}
                  label={
                    <span>
                      Report character color (
                      <Link
                        href="https://github.com/jmlee337/replay-manager-for-slippi/blob/2.7.1/src/docs/color.md"
                        target="_blank"
                        rel="noreferrer"
                      >
                        docs
                      </Link>
                      )
                    </span>
                  }
                  labelPlacement="end"
                  set={async (checked) => {
                    await window.electron.setSmuggleCostumeIndex(checked);
                    setSmuggleCostumeIndex(checked);
                  }}
                />
              )}
              <LabeledCheckbox
                checked={hideCopyButton}
                label="Hide Copy button in Reporter"
                labelPlacement="end"
                set={async (checked) => {
                  await window.electron.setHideCopyButton(checked);
                  setHideCopyButton(checked);
                }}
              />
              <Box sx={{ pt: 1 }}>
                <FormControl fullWidth size="small">
                  <InputLabel id="enforcer-setting-select-label">
                    SLP Enforcer {enforcerVersion} (enforcer.csv)
                  </InputLabel>
                  <Select
                    labelId="enforcer-setting-select-label"
                    label={`SLP Enforcer ${enforcerVersion} (enforcer.csv)`}
                    disabled={hostFormat.enforcerSetting !== undefined}
                    value={enforcerSetting}
                    onChange={async (event) => {
                      const newEnforcerSetting = event.target
                        .value as EnforcerSetting;
                      await window.electron.setEnforcerSetting(
                        newEnforcerSetting,
                      );
                      setEnforcerSetting(newEnforcerSetting);
                    }}
                  >
                    <MenuItem value={EnforcerSetting.NONE}>Off</MenuItem>
                    <MenuItem value={EnforcerSetting.LOG_ONLY}>
                      Log Only
                    </MenuItem>
                    <MenuItem value={EnforcerSetting.POP_UP_GOOMWAVE}>
                      Alert on Goomwave
                    </MenuItem>
                    <MenuItem value={EnforcerSetting.POP_UP_ALL}>
                      Alert on All Violations
                    </MenuItem>
                  </Select>
                </FormControl>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ pt: 1 }}>
                File/folder naming placeholders:{' '}
                <Link
                  href="https://github.com/jmlee337/replay-manager-for-slippi/blob/2.7.1/src/docs/format.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  format reference
                </Link>
              </Typography>
              <Stack alignItems="center" direction="row" spacing={1}>
                <TextField
                  fullWidth
                  disabled={Boolean(hostFormat.fileNameFormat)}
                  label="File name format"
                  onChange={(event) => {
                    const newFileNameFormat = event.target.value;
                    if (newFileNameFormat) {
                      setFileNameFormat(newFileNameFormat.slice(9));
                    }
                  }}
                  size="small"
                  value={`{ordinal}${fileNameFormat}`}
                />
                <Typography variant="caption" color="text.secondary">
                  .slp
                </Typography>
                <Button
                  size="small"
                  disabled={Boolean(hostFormat.fileNameFormat)}
                  onClick={async () => {
                    setFileNameFormat(
                      await window.electron.resetFileNameFormat(),
                    );
                  }}
                  variant="outlined"
                >
                  Reset
                </Button>
              </Stack>
              <Stack alignItems="center" direction="row" spacing={1}>
                <TextField
                  fullWidth
                  disabled={Boolean(hostFormat.folderNameFormat)}
                  label="Folder name format"
                  onChange={(event) => {
                    const newFolderNameFormat = event.target.value;
                    if (newFolderNameFormat) {
                      setFolderNameFormat(newFolderNameFormat);
                    }
                  }}
                  size="small"
                  value={folderNameFormat}
                />
                <Button
                  size="small"
                  disabled={Boolean(hostFormat.folderNameFormat)}
                  onClick={async () => {
                    setFolderNameFormat(
                      await window.electron.resetFolderNameFormat(),
                    );
                  }}
                  variant="outlined"
                >
                  Reset
                </Button>
              </Stack>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={closeSettings}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
