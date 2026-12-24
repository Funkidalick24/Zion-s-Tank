// Admin controllers

const { User, Denomination, Product, Verification, Event } = require('../models');
const { createNotification } = require('../utils/notifications');

/**
 * Get all users for admin management
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function getUsers(req, res) {
  try {
    const users = await User.findAll({
      attributes: ['id', 'email', 'firstName', 'lastName', 'denominationId', 'role', 'phoneNumber', 'address', 'businessName', 'businessDescription', 'profileImageUrl', 'isVerified', 'isActive', 'trustScore', 'createdAt', 'lastLogin'],
      include: [{
        model: Denomination,
        as: 'denomination',
        attributes: ['id', 'name']
      }],
      order: [['createdAt', 'DESC']]
    });

    res.status(200).json({
      success: true,
      data: users
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving users'
    });
  }
}

/**
 * Update user role
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function updateUserRole(req, res) {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    // Validate the target and prevent administrators from changing their own access level.
    const targetId = Number(userId);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ success: false, message: 'You cannot change your own role.' });
    }

    // Validate role
    const validRoles = ['buyer', 'seller', 'both', 'admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid role'
      });
    }

    // Update user role and report missing targets clearly.
    const target = await User.findByPk(targetId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    await target.update({ role });

    res.status(200).json({
      success: true,
      message: 'User role updated successfully'
    });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating user role'
    });
  }
}

/**
 * Update user verification status
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function updateUserVerification(req, res) {
  try {
    const { userId } = req.params;
    const { isVerified } = req.body;
    const targetId = Number(userId);
    if (!Number.isInteger(targetId) || targetId <= 0 || typeof isVerified !== 'boolean') {
      return res.status(400).json({ success: false, message: 'A valid user ID and boolean verification status are required.' });
    }
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ success: false, message: 'You cannot change your own verification status.' });
    }
    const target = await User.findByPk(targetId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    await target.update({ isVerified });

    res.status(200).json({
      success: true,
      message: `User ${isVerified ? 'verified' : 'unverified'} successfully`
    });
  } catch (error) {
    console.error('Update user verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating verification status'
    });
  }
}

/**
 * Update user active status
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function updateUserStatus(req, res) {
  try {
    const { userId } = req.params;
    const { isActive } = req.body;
    const targetId = Number(userId);
    if (!Number.isInteger(targetId) || targetId <= 0 || typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'A valid user ID and boolean active status are required.' });
    }
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own account.' });
    }
    const target = await User.findByPk(targetId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    await target.update({
      isActive,
      // Revoke previously issued tokens so reactivation cannot revive old sessions.
      tokenVersion: Number(target.tokenVersion || 0) + 1
    });

    res.status(200).json({
      success: true,
      message: `User ${isActive ? 'activated' : 'deactivated'} successfully`
    });
  } catch (error) {
    console.error('Update user status error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating user status'
    });
  }
}

/**
 * Get all denominations for admin management
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function getDenominations(req, res) {
  try {
    const denominations = await Denomination.findAll({
      order: [['createdAt', 'DESC']]
    });

    res.status(200).json({
      success: true,
      data: denominations
    });
  } catch (error) {
    console.error('Get denominations error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving denominations'
    });
  }
}

/**
 * Create a new denomination
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function createDenomination(req, res) {
  try {
    const { name, description } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 || (description !== undefined && (typeof description !== 'string' || description.length > 1000))) {
      return res.status(400).json({ success: false, message: 'Provide a valid denomination name and description.' });
    }
    const normalizedName = name.trim();

    // Check if denomination already exists
    const existingDenomination = await Denomination.findOne({ where: { name: normalizedName } });
    if (existingDenomination) {
      return res.status(400).json({
        success: false,
        message: 'Denomination with this name already exists'
      });
    }

    const denomination = await Denomination.create({
      name: normalizedName,
      description: description ? description.trim() : ''
    });

    res.status(201).json({
      success: true,
      message: 'Denomination created successfully',
      data: denomination
    });
  } catch (error) {
    console.error('Create denomination error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating denomination'
    });
  }
}

/**
 * Update a denomination
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function updateDenomination(req, res) {
  try {
    const { denominationId } = req.params;
    const { name, description } = req.body;

    // Check if another denomination with the same name exists
    const existingDenomination = await Denomination.findOne({
      where: { name, id: { [require('sequelize').Op.ne]: denominationId } }
    });
    if (existingDenomination) {
      return res.status(400).json({
        success: false,
        message: 'Another denomination with this name already exists'
      });
    }

    await Denomination.update({
      name,
      description: description || ''
    }, { where: { id: denominationId } });

    res.status(200).json({
      success: true,
      message: 'Denomination updated successfully'
    });
  } catch (error) {
    console.error('Update denomination error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating denomination'
    });
  }
}

/**
 * Delete a denomination
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 */
async function deleteDenomination(req, res) {
  try {
    const { denominationId } = req.params;

    // Check if denomination is being used by any users
    const usersUsingDenomination = await User.findAll({
      where: { denominationId }
    });

    if (usersUsingDenomination.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete denomination that is being used by users'
      });
    }

    await Denomination.destroy({ where: { id: denominationId } });

    res.status(200).json({
      success: true,
      message: 'Denomination deleted successfully'
    });
  } catch (error) {
    console.error('Delete denomination error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting denomination'
    });
  }
}


async function getAdminOverview(req, res) {
  try {
    const [totalMembers, activeMembers, verifiedMembers, pendingProducts, pendingVerifications, upcomingEvents] = await Promise.all([
      User.count(),
      User.count({ where: { isActive: true } }),
      User.count({ where: { isVerified: true, isActive: true } }),
      Product.count({ where: { isApproved: false, isActive: true } }),
      Verification.count({ where: { status: 'pending' } }),
      Event.count({ where: { eventDate: { [require('sequelize').Op.gte]: new Date() } } })
    ]);
    return res.json({ success: true, overview: { totalMembers, activeMembers, verifiedMembers, pendingProducts, pendingVerifications, upcomingEvents } });
  } catch (error) {
    console.error('Get admin overview error:', error);
    return res.status(500).json({ success: false, message: 'Unable to load admin overview.' });
  }
}

async function getPendingProducts(req, res) {
  try {
    const products = await Product.findAll({
      where: {
        isApproved: false,
        isActive: true
      },
      include: [
        {
          model: User,
          as: 'seller',
          attributes: ['id', 'firstName', 'lastName', 'businessName', 'email']
        },
        {
          model: require('../models').Category,
          as: 'category'
        }
      ],
      order: [['createdAt', 'ASC']]
    });

    return res.json({ success: true, products });
  } catch (error) {
    console.error('Pending products error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve pending products.'
    });
  }
}

async function moderateProduct(req, res) {
  try {
    const productId = Number(req.params.productId);
    const { approved, note } = req.body || {};

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID.'
      });
    }

    if (typeof approved !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'A valid approval decision is required.'
      });
    }

    if (note !== undefined && (typeof note !== 'string' || note.length > 1000)) {
      return res.status(400).json({
        success: false,
        message: 'Feedback must be 1,000 characters or fewer.'
      });
    }

    if (!approved && !(note || '').trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide feedback when returning a listing.'
      });
    }

    const product = await Product.findByPk(productId);

    if (!product || !product.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Active product not found.'
      });
    }

    if (product.isApproved) {
      return res.status(409).json({
        success: false,
        message: 'This product has already been approved.'
      });
    }

    await product.update({
      isApproved: approved,
      moderationNote: approved ? null : note.trim()
    });

    await createNotification({
      userId: product.sellerId,
      type: 'product',
      title: approved ? 'Product approved' : 'Product needs changes',
      body: approved
        ? `Your listing "${product.name}" has been approved.`
        : `Your listing "${product.name}" needs changes: ${note.trim()}`,
      resourceType: 'product',
      resourceId: product.id
    });

    return res.json({
      success: true,
      message: approved
        ? 'Product approved successfully.'
        : 'Product returned to seller with feedback.'
    });
  } catch (error) {
    console.error('Product moderation error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to moderate product.'
    });
  }
}

module.exports = {
  getPendingProducts,
  moderateProduct,
  getAdminOverview,
  getUsers,
  updateUserRole,
  updateUserVerification,
  updateUserStatus,
  getDenominations,
  createDenomination,
  updateDenomination,
  deleteDenomination
};