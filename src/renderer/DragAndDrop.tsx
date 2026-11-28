import {
  Chip,
  ThemeOptions,
  ThemeProvider,
  Tooltip,
  createTheme,
} from '@mui/material';
import { CSSProperties, DragEvent, ReactElement } from 'react';
import { Id, NameWithHighlight, PlayerOverrides } from '../common/types';
import { luckyTheme } from './theme';
import { highlightColor } from '../common/constants';

function parseId(id: string): Id {
  try {
    const parsed = Number(id);
    return Number.isInteger(parsed) ? parsed : id;
  } catch {
    return id;
  }
}

function Name({ nameWithHighlight }: { nameWithHighlight: NameWithHighlight }) {
  if (!nameWithHighlight.highlight) {
    return nameWithHighlight.name;
  }

  return (
    <>
      <span>
        {nameWithHighlight.name.substring(0, nameWithHighlight.highlight.start)}
      </span>
      <span style={{ backgroundColor: highlightColor }}>
        {nameWithHighlight.name.substring(
          nameWithHighlight.highlight.start,
          nameWithHighlight.highlight.end,
        )}
      </span>
      <span>
        {nameWithHighlight.name.substring(nameWithHighlight.highlight.end)}
      </span>
    </>
  );
}

export function DraggableChip({
  entrantId,
  nameWithHighlight,
  participantId,
  prefix,
  pronouns,
  selectedChipData,
  setSelectedChipData,
  elevate,
}: {
  entrantId: Id;
  nameWithHighlight: NameWithHighlight;
  participantId: Id;
  prefix: string;
  pronouns: string;
  selectedChipData: PlayerOverrides;
  setSelectedChipData: ({
    displayName,
    entrantId,
    participantId,
    prefix,
    pronouns,
  }: {
    displayName: string;
    entrantId: Id;
    participantId: Id;
    prefix: string;
    pronouns: string;
  }) => void;
  elevate?: boolean;
}) {
  const dragStart = (event: DragEvent<HTMLDivElement>) => {
    event.dataTransfer.setData(
      'text/plain',
      JSON.stringify({
        displayName: event.currentTarget.dataset.displayName,
        entrantId: event.currentTarget.dataset.entrantId,
        participantId: event.currentTarget.dataset.participantId,
        prefix: event.currentTarget.dataset.prefix,
        pronouns: event.currentTarget.dataset.pronouns,
      }),
    );
  };
  const selected =
    selectedChipData.entrantId === entrantId &&
    selectedChipData.participantId === participantId;

  return (
    <ThemeProvider
      theme={createTheme(luckyTheme, {
        components: {
          MuiButtonBase: {
            defaultProps: {
              disableRipple: true,
            },
          },
        },
        palette: {
          primary: {
            contrastText: '#061710',
            light: '#34d399',
            main: '#34d399',
            dark: '#34d399',
          },
          action: {
            hover: 'rgba(52, 211, 153, 0.12)',
          },
        },
      })}
    >
      <Chip
        color={selected ? 'primary' : undefined}
        data-display-name={nameWithHighlight.name}
        data-entrant-id={entrantId.toString(10)}
        data-participant-id={participantId.toString(10)}
        data-prefix={prefix}
        data-pronouns={pronouns}
        draggable
        onClick={() => {
          if (selected) {
            setSelectedChipData({
              displayName: '',
              entrantId: 0,
              participantId: 0,
              prefix: '',
              pronouns: '',
            });
          } else {
            setSelectedChipData({
              displayName: nameWithHighlight.name,
              entrantId,
              participantId,
              prefix,
              pronouns,
            });
          }
        }}
        onDragStart={dragStart}
        label={<Name nameWithHighlight={nameWithHighlight} />}
        sx={{
          backgroundColor: !selected && elevate ? '#0f1117' : undefined,
          zIndex: (theme) => {
            if (selected) {
              return theme.zIndex.drawer + 4;
            }
            if (elevate) {
              return theme.zIndex.drawer + 2;
            }
            return undefined;
          },
        }}
        variant={selected ? 'filled' : 'outlined'}
      />
    </ThemeProvider>
  );
}

DraggableChip.defaultProps = {
  elevate: false,
};

export function DroppableChip({
  active,
  avatar,
  label,
  outlined,
  selectedChipData,
  style,
  onClickOrDrop,
  elevate,
}: {
  active: boolean;
  avatar?: ReactElement | undefined;
  label: string;
  outlined: boolean;
  selectedChipData: PlayerOverrides;
  style: CSSProperties;
  onClickOrDrop: (
    displayName: string,
    entrantId: Id,
    participantId: Id,
    prefix: string,
    pronouns: string,
  ) => void;
  elevate?: boolean;
}) {
  const drop = (event: DragEvent<HTMLDivElement>) => {
    const json = JSON.parse(event.dataTransfer.getData('text/plain'));
    onClickOrDrop(
      json.displayName,
      parseId(json.entrantId),
      parseId(json.participantId),
      json.prefix,
      json.pronouns,
    );
  };

  const dragEnterOver = (event: DragEvent<HTMLDivElement>) => {
    if (active) {
      event.preventDefault();
    }
  };

  const selectedChip = Boolean(
    selectedChipData.entrantId && selectedChipData.participantId,
  );

  const themeOptions: ThemeOptions = {
    palette: {
      secondary: {
        contrastText: '#061710',
        light: '#a78bfa',
        main: '#a78bfa',
        dark: '#a78bfa',
      },
    },
  };
  if (avatar) {
    themeOptions.components = {
      MuiChip: {
        styleOverrides: {
          label: {
            alignItems: 'center',
            display: 'flex',
            flexGrow: 1,
          },
        },
      },
    };
  }

  const chip = (
    <Chip
      avatar={avatar}
      color={active && selectedChip ? 'secondary' : undefined}
      onClick={
        active && selectedChip
          ? (event) => {
              onClickOrDrop(
                selectedChipData.displayName,
                selectedChipData.entrantId,
                selectedChipData.participantId,
                selectedChipData.prefix,
                selectedChipData.pronouns,
              );
              event.stopPropagation();
            }
          : undefined
      }
      onDrop={drop}
      onDragEnter={dragEnterOver}
      onDragOver={dragEnterOver}
      label={label}
      style={style}
      sx={{
        backgroundColor:
          active && elevate && !selectedChip ? '#0f1117' : undefined,
        zIndex: (theme) => {
          if (active && selectedChip) {
            return theme.zIndex.drawer + 4;
          }
          if (active && elevate) {
            return theme.zIndex.drawer + 2;
          }
          return undefined;
        },
      }}
      variant={outlined && !selectedChip ? 'outlined' : 'filled'}
    />
  );

  return (
    <ThemeProvider theme={createTheme(luckyTheme, themeOptions)}>
      {active ? (
        <Tooltip
          arrow
          title={
            selectedChip
              ? `Click to assign ${selectedChipData.displayName}`
              : 'Drop here!'
          }
        >
          {chip}
        </Tooltip>
      ) : (
        chip
      )}
    </ThemeProvider>
  );
}

DroppableChip.defaultProps = {
  avatar: undefined,
  elevate: false,
};
