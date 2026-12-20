import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import api from '../services/api';

const AboutUs = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const fromLogin = searchParams.get('from') === 'login';

    const userInfo = JSON.parse(localStorage.getItem('userInfo') || 'null');
    const isLoggedIn = !!userInfo;
    const isAdmin = userInfo?.user?.role?.toLowerCase() === 'admin';

    const [videoPath, setVideoPath] = useState('');
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef(null);
    const BASE_URL = api.defaults.baseURL.replace('/api', '');

    useEffect(() => {
        const fetchMedia = async () => {
            try {
                const { data } = await api.get('/about-media');
                if (data && data.videoPath) {
                    setVideoPath(data.videoPath);
                }
            } catch (error) {
                console.warn('Could not fetch about media:', error.message);
            }
        };
        fetchMedia();
    }, []);

    const handleUploadClick = () => {
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('video', file);

        setUploading(true);
        try {
            const { data } = await api.post('/about-media', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            if (data && data.videoPath) {
                setVideoPath(data.videoPath);
                alert("Video uploaded successfully.");
            }
        } catch (error) {
            console.error('Upload error:', error);
            alert("Error uploading video. Check console for details.");
        } finally {
            setUploading(false);
            e.target.value = '';
        }
    };

    const handleDelete = async () => {
        if (!window.confirm("Are you sure you want to delete this video?")) return;
        
        try {
            await api.delete('/about-media');
            setVideoPath('');
            alert("Video deleted successfully.");
        } catch (error) {
            console.error('Delete error:', error);
            alert("Error deleting video.");
        }
    };

    const content = (
        <div style={{ padding: isLoggedIn && !fromLogin ? '0' : '2rem' }}>
            <div className="card" style={{ maxWidth: '800px', margin: '0 auto', padding: '2.5rem' }}>
                <div style={{ marginBottom: '2rem' }}>
                    <h2 style={{ fontSize: '1.8rem', margin: '0 0 10px 0', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <i className="fas fa-info-circle"></i>
                        About Us
                    </h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', lineHeight: '1.6', margin: 0 }}>
                        Welcome to Smart SIP, your smart partner in modern web-based trading and investment tracking. 
                        We aim to simplify your financial journey by offering powerful analytical tools, real-time tracking, 
                        and intuitive dashboard experiences.
                    </p>
                </div>

                {/* Video Player */}
                <div style={{ marginBottom: '2.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                        <h3 style={{ fontSize: '1.2rem', margin: 0, fontWeight: '600' }}>
                            <i className="fas fa-video" style={{ marginRight: '8px', color: 'var(--primary)' }}></i>
                            How it Works
                        </h3>
                        {isAdmin && (
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <input 
                                    type="file" 
                                    accept="video/*" 
                                    style={{ display: 'none' }} 
                                    ref={fileInputRef} 
                                    onChange={handleFileChange} 
                                />
                                <button className="btn btn-primary" style={{ padding: '5px 10px', fontSize: '0.85rem' }} onClick={handleUploadClick} disabled={uploading}>
                                    {uploading ? 'Uploading...' : (videoPath ? 'Replace Video' : 'Upload Video')}
                                </button>
                                {videoPath && (
                                    <button className="btn" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', padding: '5px 10px', fontSize: '0.85rem' }} onClick={handleDelete}>
                                        Delete
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    <div style={{
                        position: 'relative',
                        width: '100%',
                        paddingTop: '56.25%', // 16:9 Aspect Ratio
                        borderRadius: '12px',
                        overflow: 'hidden',
                        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.3)',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        backgroundColor: '#000',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}>
                        {videoPath ? (
                            <video 
                                src={`${BASE_URL}${videoPath}`} 
                                controls 
                                controlsList="nodownload" 
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'contain'
                                }}
                            ></video>
                        ) : (
                            <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: 'var(--text-muted)' }}>
                                <i className="fas fa-film" style={{ fontSize: '3rem', marginBottom: '10px', opacity: 0.5 }}></i>
                                <p style={{ margin: 0 }}>No introduction video available.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Content Section */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px', marginBottom: '2.5rem' }}>
                    <div style={{ padding: '20px', borderRadius: '10px', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)' }}>
                        <h4 style={{ margin: '0 0 10px 0', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <i className="fas fa-chart-line" style={{ color: 'var(--success)' }}></i>
                            Real-time Tracking
                        </h4>
                        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.5' }}>
                            Monitor your holding values, realized profits & losses, and transaction ledger books with up-to-date accurate pricing.
                        </p>
                    </div>

                    <div style={{ padding: '20px', borderRadius: '10px', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)' }}>
                        <h4 style={{ margin: '0 0 10px 0', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <i className="fas fa-shield-alt" style={{ color: 'var(--warning)' }}></i>
                            Secure & Trustworthy
                        </h4>
                        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.5' }}>
                            Equipped with role-based routing and administrator controls to safeguard financial activities and user allocation limits.
                        </p>
                    </div>
                </div>

                {(!isLoggedIn || fromLogin) && (
                    <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                        <button className="btn btn-primary" onClick={() => navigate('/login')} style={{ padding: '8px 20px' }}>
                            <i className="fas fa-arrow-left"></i> Back to Login
                        </button>
                    </div>
                )}
            </div>
        </div>
    );

    if (!isLoggedIn || fromLogin) {
        return (
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-body)' }}>
                {content}
            </div>
        );
    }

    return <Layout title="About Us">{content}</Layout>;
};

export default AboutUs;
