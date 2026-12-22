'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { User } from '@/app/generated/prisma';
import { createNewVideo } from '@/action/video';
import AnimationCard from './AnimationCard';
import { AnimationItem, UserLite } from './types';

interface Props {
    data: AnimationItem[];
    moviePath: string;       // id ของ AnimationState (category)
    projectId: string;
    orgPath: string;
    user: User;
    members?: UserLite[];    // สมาชิกโปรเจกต์ สำหรับ assign
    canManage?: boolean;     // approve / status / assign (ผูกกับ ProjectRole)
}

const Animation = ({
    data,
    moviePath,
    projectId,
    orgPath,
    user,
    members = [],
    canManage = true,
}: Props) => {
    const [step, setStep] = useState<'idle' | 'form'>('idle');
    const [videoTitle, setVideoTitle] = useState('');
    const [videoDescription, setVideoDescription] = useState('');
    const [titleError, setTitleError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleOpenForm = () => {
        setVideoTitle('');
        setVideoDescription('');
        setTitleError('');
        setStep('form');
    };

    const handleSubmitForm = async () => {
        if (submitting) return;

        const title = videoTitle.trim();

        if (!title) {
            setTitleError('please enter video title');
            return;
        }

        if (data.some((item) => item.title === title)) {
            setTitleError('title already in used');
            return;
        }

        setSubmitting(true);

        const result = await createNewVideo(
            {
                title,
                userId: user.id,
                projectId,
                categoryId: moviePath,
                status: 'in-progress',
                description: videoDescription,
            },
            'animation',
        );

        setSubmitting(false);

        if (result?.error) {
            setTitleError(result.error);
            return; // อยู่ที่ form เพื่อให้แก้ title
        }

        setStep('idle');
    };

    return (
        <div className="flex flex-col w-full h-full p-10 pt-26 overflow-auto">
            <div className="w-full flex justify-end">
                <Button className="btn-custom" onClick={handleOpenForm}>
                    Add Animation
                </Button>
            </div>

            {/* Form สร้าง animation ใหม่ */}
            {step === 'form' && (
                <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/40">
                    <div className="bg-white rounded-2xl shadow-2xl p-8 flex flex-col gap-5 w-96">
                        <h3 className="font-semibold text-gray-700">New Animation</h3>

                        <div className="flex flex-col gap-2">
                            <Label htmlFor="video-title">Title</Label>
                            <Input
                                id="video-title"
                                placeholder="title of the video"
                                value={videoTitle}
                                onChange={(e) => {
                                    setVideoTitle(e.target.value);
                                    setTitleError('');
                                }}
                                onKeyDown={(e) => e.key === 'Enter' && handleSubmitForm()}
                            />

                            <Label htmlFor="video-description">Description</Label>
                            <Input
                                id="video-description"
                                placeholder="description of the video"
                                value={videoDescription}
                                onChange={(e) => setVideoDescription(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSubmitForm()}
                            />

                            {titleError && (
                                <span className="text-red-500 text-xs">{titleError}</span>
                            )}
                        </div>

                        <div className="flex gap-3 justify-end">
                            <Button variant="outline" onClick={() => setStep('idle')}>
                                Cancel
                            </Button>
                            <Button onClick={handleSubmitForm} disabled={submitting}>
                                {submitting ? 'Creating...' : 'Create'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* รายการ animation */}
            {data.map((item) => (
                <AnimationCard
                    key={item.id}
                    item={item}
                    members={members}
                    canManage={canManage}
                    href={`/auth/org/${orgPath}/project/${projectId}/animation/${moviePath}/${item.id}`}
                    calendarLink={`/auth/org/${orgPath}/project/projectsetting/${projectId}/calendar`}
                />
            ))}

            {data.length === 0 && (
                <p className="text-sm text-gray-400 mt-10 text-center">
                    No animations yet
                </p>
            )}
        </div>
    );
};

export default Animation;