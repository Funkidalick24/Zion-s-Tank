// Authentication controllers
const { User, Denomination } = require('../models');
const { hashPassword, comparePassword, generateToken } = require('../utils/auth');
const { validateRegistrationInput } = require('../utils/securityValidation');

/**
 * Register a new user
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function register(req, res) {
  try {
    const {
      email,
      password,
      firstName,
      lastName,
      denominationId
    } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const validation = validateRegistrationInput({ email: normalizedEmail, password, firstName, lastName, role: req.body.role });
    if (!validation.valid) return res.status(400).json({ success: false, message: validation.message });
    const requestedRole = validation.role;

    // Check if user already exists
    
    const existingUser = await User.findOne({ where: { email: normalizedEmail } });
    

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists'
      });
    }

    // Validate denomination if provided
    if (denominationId) {
      
      const denomination = await Denomination.findByPk(denominationId);
      

      if (!denomination) {
        return res.status(400).json({
          success: false,
          message: 'Invalid denomination'
        });
      }
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create user
    const user = await User.create({
      email: normalizedEmail,
      passwordHash: hashedPassword,
      firstName,
      lastName,
      denominationId: denominationId || null,
      role: requestedRole
    });

    // Generate enhanced JWT token with session metadata
    const sessionInfo = {
      userAgent: req.get('User-Agent') || 'unknown',
      ip: req.ip || req.connection.remoteAddress || 'unknown'
    };
    const token = generateToken(user, sessionInfo);

    // Return user data without password hash
    const userData = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      denominationId: user.denominationId,
      role: user.role,
      isVerified: user.isVerified,
      trustScore: user.trustScore
    };

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: userData
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during registration'
    });
  }
}

/**
 * Login user
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function login(req, res) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    const normalizedEmail = email.trim().toLowerCase();

    // Check if user exists
    const user = await User.findOne({ where: { email: normalizedEmail } });

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid credentials' });
    }
    if (!user.isActive) return res.status(403).json({ success: false, message: 'This account has been deactivated.' });

    // Check password
    const isMatch = await comparePassword(password, user.passwordHash);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Update last login
    await User.update({ lastLogin: new Date() }, { where: { id: user.id } });

    // Generate enhanced JWT token with session metadata
    const sessionInfo = {
      userAgent: req.get('User-Agent') || 'unknown',
      ip: req.ip || req.connection.remoteAddress || 'unknown'
    };
    const token = generateToken(user, sessionInfo);

    // Return user data without password hash
    const userData = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      denominationId: user.denominationId,
      role: user.role,
      isVerified: user.isVerified,
      trustScore: user.trustScore
    };

    res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: userData
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error during login' 
    });
  }
}

/**
 * Logout user from current session
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function logout(req, res) {
  try {
    await User.increment('tokenVersion', { by: 1, where: { id: req.user.id } });
    return res.status(200).json({ success: true, message: 'Logout successful. Please sign in again on your next visit.' });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ success: false, message: 'Unable to log out.' });
  }
}

/**
 * Logout user from all devices
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function logoutAll(req, res) {
  try {
    await User.increment('tokenVersion', { by: 1, where: { id: req.user.id } });
    return res.status(200).json({ success: true, message: 'All sessions have been revoked. Please sign in again.' });
  } catch (error) {
    console.error('Logout all error:', error);
    return res.status(500).json({ success: false, message: 'Unable to revoke sessions.' });
  }
}

/**
 * Get current user profile
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function getProfile(req, res) {
  try {
    // User is already attached to req by authentication middleware
    const user = req.user;
    
    // Get denomination name if user has one
    let denominationName = null;
    if (user.denominationId) {
      const denomination = await Denomination.findByPk(user.denominationId);
      if (denomination) {
        denominationName = denomination.name;
      }
    }
    
    // Return user data
    const userData = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      denominationId: user.denominationId,
      denominationName: denominationName,
      role: user.role,
      phoneNumber: user.phoneNumber,
      address: user.address,
      businessName: user.businessName,
      businessDescription: user.businessDescription,
      profileImageUrl: user.profileImageUrl,
      isVerified: user.isVerified,
      trustScore: user.trustScore,
      createdAt: user.createdAt,
      lastLogin: user.lastLogin
    };
    
    res.status(200).json({
      success: true,
      user: userData
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error retrieving profile' 
    });
  }
}

/**
 * Update user profile
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function updateProfile(req, res) {
  try {
    const userId = req.user.id;
    const body = req.body || {};
    const updates = {};

    for (const field of ['firstName', 'lastName', 'phoneNumber', 'address', 'businessName', 'businessDescription']) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        const value = body[field];
        if (value !== null && (typeof value !== 'string' || value.length > (field === 'businessDescription' || field === 'address' ? 5000 : 160))) {
          return res.status(400).json({ success: false, message: `Invalid ${field} value.` });
        }
        updates[field] = typeof value === 'string' ? value.trim() : value;
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'email')) {
      if (typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) || body.email.length > 254) {
        return res.status(400).json({ success: false, message: 'A valid email address is required.' });
      }
      const email = body.email.trim().toLowerCase();
      if (email !== String(req.user.email).toLowerCase()) {
        const existingUser = await User.findOne({ where: { email } });
        if (existingUser) return res.status(409).json({ success: false, message: 'Email is already in use.' });
      }
      updates.email = email;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'denominationId')) {
      if (body.denominationId === null || body.denominationId === '') {
        updates.denominationId = null;
      } else {
        const parsedId = Number(body.denominationId);
        if (!Number.isInteger(parsedId) || parsedId <= 0 || !(await Denomination.findByPk(parsedId))) {
          return res.status(400).json({ success: false, message: 'Invalid denomination.' });
        }
        updates.denominationId = parsedId;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid profile fields were provided.' });
    }

    await User.update(updates, { where: { id: userId } });
    const updatedUser = await User.findByPk(userId, { attributes: { exclude: ['passwordHash'] } });

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: updatedUser
    });
  } catch (error) {
    console.error('Update profile error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error updating profile'
    });
  }
}

/**
 * Change user password
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function changePassword(req, res) {
  try {
    const userId = req.user.id;
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 10 || newPassword.length > 128) {
      return res.status(400).json({ success: false, message: 'Provide your current password and a new password between 10 and 128 characters.' });
    }

    // Get user with password hash
    const user = await User.findByPk(userId);

    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    // Verify current password
    const isCurrentPasswordValid = await comparePassword(currentPassword, user.passwordHash);
    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Hash new password
    const hashedNewPassword = await hashPassword(newPassword);

    // Update password
    await User.update({
      passwordHash: hashedNewPassword,
      tokenVersion: require('sequelize').literal('token_version + 1')
    }, { where: { id: userId } });

    res.status(200).json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error changing password'
    });
  }
}

module.exports = {
  register,
  login,
  logout,
  logoutAll,
  getProfile,
  updateProfile,
  changePassword
};