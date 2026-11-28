import {
  Alert,
  Button,
  CircularProgress,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { FormEvent, useState } from 'react';
import { Refresh } from '@mui/icons-material';
import { AdminedTournament } from '../common/types';

export default function StartggTournamentForm({
  gettingAdminedTournaments,
  adminedTournaments,
  gettingTournament,
  getAdminedTournaments,
  getTournament,
  close,
}: {
  gettingAdminedTournaments: boolean;
  adminedTournaments: AdminedTournament[];
  gettingTournament: boolean;
  getAdminedTournaments: () => Promise<void>;
  getTournament: (maybeSlug: string, initial?: boolean) => Promise<void>;
  close: () => void;
}) {
  const [error, setError] = useState('');
  const loadTournament = async (slug: string) => {
    setError('');
    try {
      await getTournament(slug.trim(), true);
      close();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message.replace(
              /^Error invoking remote method '[^']+': (?:Error: )?/,
              '',
            )
          : 'Could not load tournament. Try again.',
      );
    }
  };
  const refresh = async () => {
    setError('');
    try {
      await getAdminedTournaments();
    } catch {
      setError(
        'Could not load tournaments. Check your account connection and try again.',
      );
    }
  };
  const getTournamentOnSubmit = async (event: FormEvent<HTMLFormElement>) => {
    const target = event.target as typeof event.target & {
      slug: { value: string };
    };
    const slugOrShort = target.slug.value;
    event.preventDefault();
    event.stopPropagation();
    if (slugOrShort.trim()) await loadTournament(slugOrShort);
  };

  return (
    <>
      <Stack
        alignItems="center"
        direction="row"
        justifyContent="space-between"
        marginRight="16px"
      >
        <DialogTitle>Set start.gg tournament</DialogTitle>
        {gettingAdminedTournaments ? (
          <CircularProgress size="24px" style={{ padding: '8px' }} />
        ) : (
          <Tooltip arrow title="Refresh">
            <IconButton disabled={gettingTournament} onClick={refresh}>
              <Refresh />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
      <DialogContent sx={{ pl: 0, pr: 0, pt: 0 }}>
        {error && (
          <Alert severity="error" sx={{ mx: 3, mb: 2 }}>
            {error}
          </Alert>
        )}
        <form
          style={{
            alignItems: 'center',
            display: 'flex',
            margin: '8px 24px',
            gap: '8px',
          }}
          onSubmit={getTournamentOnSubmit}
        >
          <TextField
            label="Tournament Slug"
            name="slug"
            placeholder="super-smash-con-2023"
            size="small"
            variant="outlined"
          />
          <Button
            disabled={gettingTournament}
            endIcon={gettingTournament && <CircularProgress size="24px" />}
            type="submit"
            variant="contained"
          >
            {gettingTournament ? 'Loading…' : 'Load tournament'}
          </Button>
        </form>
        {gettingAdminedTournaments && adminedTournaments.length === 0 ? (
          <Stack direction="row" margin="8px 24px" spacing="8px">
            <CircularProgress size="24px" />
            <DialogContentText>
              Getting admined tournaments...
            </DialogContentText>
          </Stack>
        ) : (
          adminedTournaments.map((adminedTournament) => (
            <ListItemButton
              key={adminedTournament.slug}
              style={{ paddingLeft: '24px', paddingRight: '24px' }}
              disabled={gettingTournament}
              onClick={() => loadTournament(adminedTournament.slug)}
            >
              <ListItemText
                style={{ overflowX: 'hidden', whiteSpace: 'nowrap' }}
              >
                {adminedTournament.name}{' '}
                <Typography variant="caption">
                  ({adminedTournament.slug})
                </Typography>
              </ListItemText>
            </ListItemButton>
          ))
        )}
      </DialogContent>
    </>
  );
}
