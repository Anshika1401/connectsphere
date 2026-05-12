const User = require('./User')
const Company = require('./Company')
const Job = require('./Job')
const Application = require('./Application')
const Skill = require('./Skill')
const SkillCategory = require('./SkillCategory')
const Education = require('./Education')
const Experience = require('./Experience')
const Follow = require('./Follow')
const Connection = require('./Connection')
const Post = require('./Post')
const PostLike = require('./PostLike')
const OtpVerification = require('./OtpVerification')
const UserIdentity = require('./UserIdentity')
const { DataTypes } = require('sequelize')
const db = require('../config/db')

const UserSkill = db.define('UserSkill', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.STRING(50), allowNull: false },
    skill_id: { type: DataTypes.UUID, allowNull: false },
    group_name: { type: DataTypes.STRING(60), allowNull: false, defaultValue: 'General' },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, {
    tableName: 'user_skills',
    timestamps: false
})
User.belongsToMany(Company, {
    through: 'company_admin',
    foreignKey: 'user_id',
    as: 'companies'
})

Company.belongsToMany(User, {
    through: 'company_admin',
    foreignKey: 'company_id',
    as: 'admins'
})

Job.belongsTo(Company, {
    foreignKey: 'company_id',
    as: 'company'
})

Company.hasMany(Job, {
    foreignKey: 'company_id',
    as: 'jobs'
})

Job.hasMany(Application, {
    foreignKey: 'job_id',
    as: 'applications'
})

Application.belongsTo(Job, {
    foreignKey: 'job_id',
    as: 'job'
})

User.hasMany(Application, {
    foreignKey: 'user_id',
    as: 'applications'
})

Application.belongsTo(User, {
    foreignKey: 'user_id',
    as: 'applicant'
})

User.belongsToMany(Skill, {
    through: UserSkill,
    foreignKey: 'user_id',
    otherKey: 'skill_id',
    as: 'skills'
})

Skill.belongsToMany(User, {
    through: UserSkill,
    foreignKey: 'skill_id',
    otherKey: 'user_id',
    as: 'users',
    onDelete: 'CASCADE'
})

Job.belongsToMany(Skill, {
    through: 'job_skills',
    foreignKey: 'job_id',
    as: 'skills'
})

Skill.belongsToMany(Job, {
    through: 'job_skills',
    foreignKey: 'skill_id',
    as: 'jobs'
})

Application.belongsToMany(Skill, {
    through: 'application_skills',
    foreignKey: 'application_id',
    as: 'skills'
})

Skill.belongsToMany(Application, {
    through: 'application_skills',
    foreignKey: 'skill_id',
    as: 'applications'
})

SkillCategory.hasMany(Skill, {
    foreignKey: 'category_id',
    as: 'skills'
})

Skill.belongsTo(SkillCategory, {
    foreignKey: 'category_id',
    as: 'skillCategory'
})

User.hasMany(Education, {
    foreignKey: 'user_id',
    as: 'educations',
    onDelete: 'CASCADE'
})
Education.belongsTo(User, { foreignKey: 'user_id', as: 'user' })

User.hasMany(Experience, {
    foreignKey: 'user_id',
    as: 'experiences',
    onDelete: 'CASCADE'
})
Experience.belongsTo(User, { foreignKey: 'user_id', as: 'user' })

User.hasMany(OtpVerification, {
    foreignKey: 'user_id',
    as: 'otpVerifications',
    onDelete: 'CASCADE'
})

OtpVerification.belongsTo(User, {
    foreignKey: 'user_id',
    as: 'user'
})

User.belongsToMany(User, {
    through: Follow,
    foreignKey: 'follower_id',
    otherKey: 'followee_id',
    as: 'following'
})

User.belongsToMany(User, {
    through: Follow,
    foreignKey: 'followee_id',
    otherKey: 'follower_id',
    as: 'followers'
})

Follow.belongsTo(User, { foreignKey: 'follower_id', as: 'follower' })
Follow.belongsTo(User, { foreignKey: 'followee_id', as: 'followee' })
User.hasMany(Follow, { foreignKey: 'follower_id', as: 'followingEdges', onDelete: 'CASCADE' })
User.hasMany(Follow, { foreignKey: 'followee_id', as: 'followerEdges', onDelete: 'CASCADE' })

User.hasMany(Connection, {
    foreignKey: 'requester_id',
    as: 'sentConnectionRequests',
    onDelete: 'CASCADE'
})

User.hasMany(Connection, {
    foreignKey: 'addressee_id',
    as: 'receivedConnectionRequests',
    onDelete: 'CASCADE'
})

Connection.belongsTo(User, { foreignKey: 'requester_id', as: 'requester' })
Connection.belongsTo(User, { foreignKey: 'addressee_id', as: 'addressee' })

User.belongsToMany(User, {
    through: Connection,
    foreignKey: 'requester_id',
    otherKey: 'addressee_id',
    as: 'requestedConnections'
})

User.belongsToMany(User, {
    through: Connection,
    foreignKey: 'addressee_id',
    otherKey: 'requester_id',
    as: 'receivedConnections'
})

User.hasMany(Post, {
    foreignKey: 'author_id',
    as: 'posts',
    onDelete: 'CASCADE'
})

Post.belongsTo(User, {
    foreignKey: 'author_id',
    as: 'author'
})

Post.hasMany(PostLike, {
    foreignKey: 'post_id',
    as: 'likes',
    onDelete: 'CASCADE'
})

PostLike.belongsTo(Post, {
    foreignKey: 'post_id',
    as: 'post'
})

PostLike.belongsTo(User, {
    foreignKey: 'user_id',
    as: 'liker'
})

// ── Firebase OAuth Identity Federation ──
// NOTE: foreignKey 'internal_user_id' references Users.internal_id (not user_id).
// Sequelize needs sourceKey specified because internal_id is NOT the primary key.
User.hasMany(UserIdentity, {
    foreignKey: 'internal_user_id',
    sourceKey: 'internal_id',       // ← CRITICAL: tell Sequelize to use internal_id not user_id
    as: 'identities',
    onDelete: 'CASCADE'
})

UserIdentity.belongsTo(User, {
    foreignKey: 'internal_user_id',
    targetKey: 'internal_id',       // ← CRITICAL: same reason
    as: 'user'
})