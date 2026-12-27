import { useState } from 'react';
import type { FamilyMemberGender } from '../services/api.ts';

interface ProfileAvatarProps {
  name: string;
  gender: FamilyMemberGender | null;
  age: number | null;
  imageUrl: string | null;
  size: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<ProfileAvatarProps['size'], string> = {
  sm: 'w-7 h-7',
  md: 'w-11 h-11',
  lg: 'w-24 h-24',
};

const AVATAR_COLORS = {
  female: { background: '#DDF3EA', hair: '#285B56', clothing: '#64A992' },
  male: { background: '#DDF0F2', hair: '#344F4C', clothing: '#568F84' },
  neutral: { background: '#E8F2DC', hair: '#37665F', clothing: '#72A78B' },
};

function AvatarIllustration({
  gender,
  isChild,
}: {
  gender: FamilyMemberGender | null;
  isChild: boolean;
}) {
  const variant = gender === 'female' ? 'female' : gender === 'male' ? 'male' : 'neutral';
  const colors = AVATAR_COLORS[variant];

  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="h-full w-full">
      <circle cx="32" cy="32" r="32" fill={colors.background} />
      {variant === 'female' ? (
        <path
          d={isChild
            ? 'M15 30C13 15 21 7 32 7s19 8 17 23l-2 17c-1 6-7 9-15 9s-14-3-15-9z'
            : 'M14 30C12 14 21 5 32 5s20 9 18 25l-2 17c-1 7-7 10-16 10s-15-3-16-10z'}
          fill={colors.hair}
        />
      ) : variant === 'male' ? (
        <path
          d={isChild
            ? 'M15 28C14 14 21 7 32 7s18 7 17 21l-5-5c-7 2-17 1-25-3z'
            : 'M15 27C14 13 21 5 32 5s18 8 17 22l-5-5c-7 2-17 1-25-3z'}
          fill={colors.hair}
        />
      ) : (
        <path
          d={isChild
            ? 'M14 29C12 16 19 6 32 6s20 10 18 23l-4-4c-2-2-4-2-6 0l-3-4c-3-2-6-2-9 0l-4 4c-3-2-6-1-10 4z'
            : 'M14 29C12 15 19 5 32 5s20 10 18 24l-4-4c-2-2-4-2-6 0l-3-4c-3-2-6-2-9 0l-4 4c-3-2-6-1-10 4z'}
          fill={colors.hair}
        />
      )}
      <path
        d={isChild ? 'M12 64c1-10 8-16 20-16s19 6 20 16z' : 'M10 64c1-12 9-19 22-19s21 7 22 19z'}
        fill={colors.clothing}
      />
      <path
        d={isChild ? 'M26 44h12v10H26z' : 'M26 41h12v10H26z'}
        fill="#E8B99B"
      />
      <ellipse cx="32" cy={isChild ? 29 : 27} rx={isChild ? 13 : 12} ry={isChild ? 16 : 15} fill="#F2C8AA" />
      {variant === 'female' && (
        <path
          d={isChild
            ? 'M19 19c4-8 9-11 15-10 6 0 10 4 12 11-7-2-10-6-12-9-3 5-8 8-15 8z'
            : 'M20 17c4-8 9-11 15-10 6 0 10 4 12 11-7-2-10-6-12-9-3 5-8 8-15 8z'}
          fill={colors.hair}
        />
      )}
      <path d="M25 29h2m10 0h2" stroke="#38534E" strokeWidth="2" strokeLinecap="round" />
      <path d={isChild ? 'M29 37q3 3 6 0' : 'M29 36q3 2 6 0'} fill="none" stroke="#A85F5A" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="21" cy={isChild ? 33 : 31} r="2" fill="#E9A89D" opacity=".55" />
      <circle cx="43" cy={isChild ? 33 : 31} r="2" fill="#E9A89D" opacity=".55" />
      {variant === 'male' && (
        <path
          d={isChild ? 'M20 18c4-7 9-10 15-9 4 0 7 2 10 6-7 2-16 2-25 3z' : 'M20 16c4-7 9-10 15-9 4 0 7 2 10 6-7 2-16 2-25 3z'}
          fill={colors.hair}
        />
      )}
      {variant === 'neutral' && (
        <path
          d={isChild ? 'M20 17c3-7 8-10 13-10 5 0 9 3 11 8l-4 1-3-4-5 4-4-3-4 5z' : 'M20 15c3-7 8-10 13-10 5 0 9 3 11 8l-4 1-3-4-5 4-4-3-4 5z'}
          fill={colors.hair}
        />
      )}
      <path
        d={isChild ? 'M26 51l6 5 6-5' : 'M26 49l6 5 6-5'}
        fill="none"
        stroke="#F0F8F3"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProfileAvatar({ name, gender, age, imageUrl, size }: ProfileAvatarProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const validImageUrl =
    imageUrl && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageUrl)
      ? imageUrl
      : null;
  const imageToShow = validImageUrl && failedImageUrl !== validImageUrl ? validImageUrl : null;

  return (
    <span
      role={imageToShow ? undefined : 'img'}
      aria-label={imageToShow ? undefined : `${name || 'Family member'} avatar`}
      className={`inline-flex shrink-0 overflow-hidden rounded-full border border-[var(--color-primary-200)] ${SIZE_CLASSES[size]}`}
    >
      {imageToShow ? (
        <img
          src={imageToShow}
          alt={`${name || 'Family member'} profile photo`}
          className="h-full w-full object-cover"
          onError={() => setFailedImageUrl(imageToShow)}
        />
      ) : (
        <AvatarIllustration gender={gender} isChild={age !== null && age < 13} />
      )}
    </span>
  );
}
