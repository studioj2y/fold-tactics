import type { FactionId } from '../core/types';

export interface FactionEmblemProps {
  readonly faction: FactionId;
  readonly className?: string;
}

/**
 * 五大势力原创纸艺纹章（彻底规避任何现实国家旗帜联想）：
 * - crimson（绯红联盟）：三瓣炽焰徽章
 * - azure（蔚蓝空域）：折纸双翼羽翎
 * - amber（琥珀商盟）：八芒鎏金罗盘星
 * - verdant（翠林守望）：森叶新芽纹章
 * - soot（煤烟帝国）：六齿重工蒸汽齿轮
 */
export function FactionEmblem({ faction, className }: FactionEmblemProps) {
  const cls = className ? `faction-emblem-svg ${className}` : 'faction-emblem-svg';

  switch (faction) {
    case 'crimson':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true" data-faction-emblem="crimson">
          {/* 跃动三瓣炽焰（外焰 + 暖金内焰心） */}
          <path
            d="M12.2 2.4c1.2 2.7 3.8 4.4 5.2 7.1 1.1 2.1.9 5.3-.6 7.5-1.4 2.1-3.5 3.6-4.8 3.6s-3.6-1.3-5-3.4c-1.5-2.3-1.6-5.4-.3-7.7.8-1.4 1.9-2.4 2.4-3.7.4 1.3 1.2 2.2 2 2.7-.2-2 .2-4.3 1.1-6.1Z"
            fill="currentColor"
            stroke="#3A2A1E"
            stroke-width="1.35"
            stroke-linejoin="round"
          />
          <path
            d="M12 10.6c1.5 1.7 2.4 3.4 2.1 5.3-.3 1.6-1.3 2.7-2.1 2.9-.9-.2-1.9-1.2-2.2-2.8-.2-1.7.7-3.4 2.2-5.4Z"
            fill="#F9DE97"
          />
        </svg>
      );

    case 'azure':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true" data-faction-emblem="azure">
          {/* 折纸双翼与中心菱星 */}
          <path
            d="M12 14.4L3.2 8.2l1.8 5.2L9.2 15l-2.6 2.8 5.4-1.4 5.4 1.4-2.6-2.8 4.2-1.6 1.8-5.2L12 14.4Z"
            fill="currentColor"
            stroke="#3A2A1E"
            stroke-width="1.35"
            stroke-linejoin="round"
          />
          <polygon
            points="12,4.4 14.4,8.6 12,12.2 9.6,8.6"
            fill="#FAF5E8"
            stroke="#3A2A1E"
            stroke-width="1.2"
            stroke-linejoin="round"
          />
        </svg>
      );

    case 'amber':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true" data-faction-emblem="amber">
          {/* 八芒鎏金罗盘星 */}
          <path
            d="M12 2.4l2.2 6.2 6.4 3.4-6.4 2.2L12 21.6l-2.2-7.4-6.4-2.2 6.4-3.4L12 2.4Z"
            fill="currentColor"
            stroke="#3A2A1E"
            stroke-width="1.35"
            stroke-linejoin="round"
          />
          <path
            d="M6.4 6.4l4.1 2.7-1.4 1.4-2.7-4.1ZM17.6 6.4l-2.7 4.1-1.4-1.4 4.1-2.7ZM17.6 17.6l-4.1-2.7 1.4-1.4 2.7 4.1ZM6.4 17.6l2.7-4.1 1.4 1.4-4.1 2.7Z"
            fill="#FAF5E8"
          />
          <polygon points="12,9.8 14.2,12 12,14.2 9.8,12" fill="#3A2A1E" />
        </svg>
      );

    case 'verdant':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true" data-faction-emblem="verdant">
          {/* 对称林冠橡叶与中心嫩芽 */}
          <path
            d="M12 3.2c2.8 2 4.8 4.4 5.2 7.5.3 2.5-.9 4.8-3 6.2-1 .7-1.7 1-2.2 1.2-.5-.2-1.2-.5-2.2-1.2-2.1-1.4-3.3-3.7-3-6.2.4-3.1 2.4-5.5 5.2-7.5Z"
            fill="currentColor"
            stroke="#3A2A1E"
            stroke-width="1.35"
            stroke-linejoin="round"
          />
          <path
            d="M12 7.2v13.2M12 11.4l2.8-2M12 14.2l-2.8-2"
            fill="none"
            stroke="#FAF5E8"
            stroke-width="1.5"
            stroke-linecap="round"
          />
        </svg>
      );

    case 'soot':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true" data-faction-emblem="soot">
          {/* 六齿蒸汽重工齿轮 */}
          <path
            d="M10.4 3h3.2l.7 2.4c.7.2 1.4.5 2 .9l2.2-1.1 2.2 2.2-1.1 2.2c.4.6.7 1.3.9 2l2.4.7v3.2l-2.4.7c-.2.7-.5 1.4-.9 2l1.1 2.2-2.2 2.2-2.2-1.1c-.6.4-1.3.7-2 .9L13.6 21h-3.2l-.7-2.4c-.7-.2-1.4-.5-2-.9l-2.2 1.1-2.2-2.2 1.1-2.2c-.4-.6-.7-1.3-.9-2L1.1 13.6v-3.2l2.4-.7c.2-.7.5-1.4.9-2L3.3 5.5l2.2-2.2 2.2 1.1c.6-.4 1.3-.7 2-.9L10.4 3Z"
            fill="currentColor"
            stroke="#3A2A1E"
            stroke-width="1.35"
            stroke-linejoin="round"
          />
          <polygon
            points="12,8.4 15.1,10.2 15.1,13.8 12,15.6 8.9,13.8 8.9,10.2"
            fill="#FAF5E8"
            stroke="#3A2A1E"
            stroke-width="1.2"
            stroke-linejoin="round"
          />
        </svg>
      );
  }
}
