// Import Files
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import Loader from '../components/Loader';

const Login = () => {
    const [mob_num, setMobNum] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        document.title = "Smart SIP | Login";
    }, []);


    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const { data } = await api.post('/users/login', {
                mob_num: mob_num.trim(),
                password
            });

            if (!data || !data.user) {
                setError('Login failed: Invalid server response structure');
                return;
            }

            localStorage.setItem('userInfo', JSON.stringify(data));
            if (data.user.role === 'admin') {
                navigate('/admin-dashboard');
            } else if (data.user.status === 'active') {
                navigate('/Dashboard');
            } else {
                setError('Account is not active');
            }

        } catch (err) {
            console.error("LOGIN ERROR CATCH:", err);
            setError(err.response?.data?.msg || err.message || 'Invalid Mobile Number or Password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
            backgroundColor: 'var(--bg-body)', color: 'var(--text-main)'
        }}>
            {loading && <Loader message="Verifying Credentials..." />}
            <div className="card" style={{ width: '100%', maxWidth: '400px', padding: '2.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                    <div style={{ marginBottom: '2rem' }}>
                        <img 
                            src={require('../assets/logo.png')} 
                            alt="Smart SIP Logo" 
                            style={{ width: '265px', height: '265px', objectFit: 'contain' }}
                        />
                    </div>
                </div>

                {error && <div style={{
                    background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', padding: '10px',
                    borderRadius: '6px', fontSize: '0.9rem', textAlign: 'center'
                }}>{error}</div>}

                <form onSubmit={handleLogin}>
                    <div style={{ marginBottom: '1.2rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: '500' }}>Mobile Number</label>
                        <input
                            type="text"
                            className="form-control"
                            value={mob_num}
                            onChange={(e) => setMobNum(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            style={{ width: '100%', padding: '12px', background: 'var(--bg-body)', color: 'var(--text-main)', border: '1px solid var(--border)', borderRadius: '8px', outline: 'none' }}
                            placeholder="Enter 10-digit mobile number"
                            required
                        />
                    </div>
                    <div style={{ marginBottom: '1.5rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: '500' }}>Password</label>
                        <div style={{ position: 'relative' }}>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                className="form-control"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                style={{ width: '100%', padding: '12px', paddingRight: '40px', background: 'var(--bg-body)', color: 'var(--text-main)', border: '1px solid var(--border)', borderRadius: '8px', outline: 'none' }}
                                placeholder="Enter password"
                                required
                            />
                            <span 
                                onClick={() => setShowPassword(!showPassword)}
                                style={{
                                    position: 'absolute',
                                    right: '12px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    cursor: 'pointer',
                                    color: 'var(--text-muted)'
                                }}
                            >
                                <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                            </span>
                        </div>
                    </div>
                    <button type="submit" className="btn btn-primary" style={{
                        width: '100%', padding: '12px', fontSize: '1rem', fontWeight: '600',
                        display: 'flex', justifyContent: 'center', alignItems: 'center',
                        textAlign: 'center'
                    }}>
                        Login to Account
                    </button>
                </form>

                <div style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem', lineHeight: '1.4' }}>
                    <span onClick={() => navigate('/contact-us?from=login')} style={{ cursor: 'pointer', color: 'var(--primary)', textDecoration: 'underline' }}>Forgot password? Contact support for recovery.</span>
                </div>

                <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-main)', marginBottom: '10px', fontWeight: '500' }}>Need assistance or want to join us?</p>
                    <button type="button" onClick={() => navigate('/contact-us')} className="btn" style={{ width: '100%', padding: '10px', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid var(--primary)', color: 'var(--primary)', fontWeight: '600', borderRadius: '8px' }}>
                        <i className="fas fa-envelope" style={{ marginRight: '8px' }}></i> Contact Us
                    </button>
                </div>

            </div>
        </div>
    );
};

export default Login;