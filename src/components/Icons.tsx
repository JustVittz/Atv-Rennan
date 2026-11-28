interface IconProps {
  size?: number;
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
});

export const UploadIcon = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
    <path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />
  </svg>
);

export const BulbIcon = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.4 10.9c.5.4.9 1 .9 1.6V17h5v-1.5c0-.6.4-1.2.9-1.6A6 6 0 0 0 12 3Z" />
  </svg>
);

export const ArchiveIcon = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="3" y="4" width="18" height="5" rx="1.5" />
    <path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9" />
    <path d="M10 13h4" />
  </svg>
);

export const ChatIcon = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M20 12a7.5 7.5 0 0 1-10.9 6.7L4 20l1.3-4.6A7.5 7.5 0 1 1 20 12Z" />
    <path d="M8.5 11.5h7M8.5 14.5h4" />
  </svg>
);

export const ExitIcon = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15" />
    <path d="M10 8l-4 4 4 4M6 12h9" />
  </svg>
);

export const SparkIcon = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.9L12 18l-1.8-5.3L4.7 10.8 10.2 9 12 3.5Z" />
    <path d="M18.5 16.5 19.2 18.4 21 19.1l-1.8.7-.7 1.9-.7-1.9-1.8-.7 1.8-.7.7-1.9Z" />
  </svg>
);

export const FileIcon = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M14 3H7a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V7.5L14 3Z" />
    <path d="M14 3v4.5h4.5M8.5 12h7M8.5 15.5h5" />
  </svg>
);

export const CheckIcon = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="m5 12.5 4.5 4.5L19 7" />
  </svg>
);

export const AlertIcon = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M12 4.5 21 20H3L12 4.5Z" />
    <path d="M12 10v4.5M12 17.25v.01" />
  </svg>
);

export const SendIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}>
    <path d="m4 12 16-8-6 16-2.5-6.5L4 12Z" />
  </svg>
);

export const RobotIcon = ({ size = 22 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="3.5" y="5.75" width="17" height="12.5" rx="6.2" />
    <rect
      x="6.7"
      y="8.7"
      width="10.6"
      height="6.7"
      rx="3.2"
      fill="currentColor"
      opacity="0.16"
      stroke="none"
    />
    <rect x="9.1" y="11.1" width="2.1" height="1.5" rx="0.75" fill="currentColor" stroke="none" />
    <rect x="12.8" y="11.1" width="2.1" height="1.5" rx="0.75" fill="currentColor" stroke="none" />
    <rect x="1.6" y="10.4" width="1.9" height="3.2" rx="0.95" />
    <rect x="20.5" y="10.4" width="1.9" height="3.2" rx="0.95" />
  </svg>
);
