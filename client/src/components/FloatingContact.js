import React, { useState, useEffect } from 'react';
import api from '../services/api';

const FloatingContact = () => {
    const [contact, setContact] = useState({
        whatsappNumber: "919819400639",
        instagramUrl: "https://instagram.com/smartsip_dummy"
    });

    useEffect(() => {
        const fetchContact = async () => {
            try {
                const { data } = await api.get('/contact');
                if (data && (data.whatsappNumber || data.instagramUrl)) {
                    setContact(prev => ({ ...prev, ...data }));
                }
            } catch (error) {
                console.warn('Could not fetch floating contact details:', error.message);
            }
        };
        fetchContact();
    }, []);

    const whatsappUrl = `https://wa.me/${contact.whatsappNumber}`;

    return (
        <div style={{
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '15px',
            zIndex: 9999
        }}>
            <a 
                href={contact.instagramUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                style={{
                    width: '50px',
                    height: '50px',
                    borderRadius: '50%',
                    background: 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '24px',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.2)',
                    textDecoration: 'none',
                    transition: 'transform 0.3s ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
            >
                <i className="fab fa-instagram"></i>
            </a>

            <a 
                href={whatsappUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                style={{
                    width: '50px',
                    height: '50px',
                    borderRadius: '50%',
                    backgroundColor: '#25D366',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '24px',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.2)',
                    textDecoration: 'none',
                    transition: 'transform 0.3s ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
            >
                <i className="fab fa-whatsapp"></i>
            </a>
        </div>
    );
};

export default FloatingContact;
