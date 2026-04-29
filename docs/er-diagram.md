# Sequelize ER Diagram

This ERD was generated from the Sequelize models in `models/`.

Legend:

- Relationships from `models/Associations.js` are Sequelize-declared.
- Relationships marked by FK-like columns in model definitions but not declared in `Associations.js` are included as inferred relationships.
- `company_admin`, `job_skills`, and `application_skills` are implicit join tables created from `belongsToMany(... through: 'table_name')`.

```mermaid
erDiagram
    ADMIN {
        STRING admin_id PK
        STRING password_hash
        DATE created_at
    }

    USER {
        STRING user_id PK
        STRING password_hash
        STRING full_name
        DATEONLY dob
        STRING email UK
        STRING phone UK
        TEXT summary
        STRING dp_url
        STRING dp_cloudinary_id
        ENUM dp_privacy
        STRING background_url
        STRING location
        STRING industry
        STRING website_url
        BOOLEAN is_open_to_work
        JSON open_to_work_roles
        JSON open_to_work_locations
        DATE created_at
    }

    COMPANY {
        STRING handle PK
        STRING full_name
        STRING summary
        STRING industry
        STRING size
        STRING website_url
        STRING logo_url
        STRING background_url
        DATE created_at
    }

    COMPANY_ADMIN {
        STRING user_id FK
        STRING company_id FK
    }

    JOB {
        UUID job_id PK
        STRING company_id FK
        STRING user_id FK
        STRING title
        TEXT summary
        STRING salary
        STRING industry
        STRING location
        DATE opened_at
        DATE open_till
        STRING jd_url
    }

    APPLICATION {
        UUID application_id PK
        UUID job_id FK
        STRING user_id FK
        ENUM status
        STRING resume_url
        DATE applied_at
    }

    SKILL_CATEGORY {
        UUID category_id PK
        STRING name UK
    }

    SKILL {
        UUID skill_id PK
        STRING name UK
        STRING category
        UUID category_id FK
    }

    USER_SKILL {
        INTEGER id PK
        STRING user_id FK
        UUID skill_id FK
        STRING group_name
        INTEGER display_order
    }

    JOB_SKILL {
        UUID job_id FK
        UUID skill_id FK
    }

    APPLICATION_SKILL {
        UUID application_id FK
        UUID skill_id FK
    }

    EDUCATION {
        INTEGER id PK
        STRING user_id FK
        STRING school
        STRING degree
        STRING field_of_study
        DATEONLY start_date
        DATEONLY end_date
        STRING grade
        TEXT description
        JSON skill_ids
    }

    EXPERIENCE {
        INTEGER id PK
        STRING user_id FK
        STRING title
        ENUM employment_type
        STRING company_name
        STRING location
        ENUM location_type
        BOOLEAN is_current
        DATEONLY start_date
        DATEONLY end_date
        STRING industry
        TEXT description
        STRING profile_headline
        JSON skill_ids
        JSON media_urls
    }

    FOLLOW {
        UUID follow_id PK
        STRING follower_id FK
        STRING followee_id FK
        DATE created_at
    }

    CONNECTION {
        UUID connection_id PK
        STRING requester_id FK
        STRING addressee_id
        STRING recipient_id FK
        STRING receiver_id
        STRING user_low_id
        STRING user_high_id
        STRING status
        DATE created_at
        DATE updated_at
    }

    POST {
        UUID post_id PK
        STRING author_id FK
        ENUM author_type
        TEXT content
        STRING media_url
        ENUM media_type
        INTEGER likes_count
        INTEGER comments_count
        INTEGER shares_count
        DATE created_at
    }

    COMMENT {
        UUID comment_id PK
        UUID post_id FK
        STRING author_id FK
        UUID parent_id FK
        TEXT content
        DATE created_at
    }

    POST_LIKE {
        UUID like_id PK
        UUID post_id FK
        STRING user_id FK
        ENUM reaction
        DATE created_at
    }

    MESSAGE {
        UUID message_id PK
        STRING sender_id FK
        STRING receiver_id FK
        TEXT content
        BOOLEAN is_read
        DATE created_at
    }

    NOTIFICATION {
        UUID notification_id PK
        STRING user_id FK
        STRING actor_id FK
        ENUM type
        STRING reference_id
        TEXT message
        BOOLEAN is_read
        DATE created_at
    }

    GROUP {
        UUID group_id PK
        STRING name
        TEXT description
        STRING cover_url
        STRING owner_id FK
        ENUM privacy
        INTEGER member_count
        DATE created_at
    }

    GROUP_MEMBER {
        UUID id PK
        UUID group_id FK
        STRING user_id FK
        ENUM role
        ENUM status
        DATE joined_at
    }

    GROUP_POST {
        UUID group_post_id PK
        UUID group_id FK
        STRING author_id FK
        TEXT content
        STRING media_url
        INTEGER likes_count
        INTEGER comments_count
        DATE created_at
    }

    %% Sequelize-declared relationships
    USER ||--o{ COMPANY_ADMIN : administers
    COMPANY ||--o{ COMPANY_ADMIN : has_admin
    COMPANY ||--o{ JOB : posts
    JOB ||--o{ APPLICATION : receives
    USER ||--o{ APPLICATION : submits
    USER ||--o{ USER_SKILL : has
    SKILL ||--o{ USER_SKILL : assigned_to
    JOB ||--o{ JOB_SKILL : requires
    SKILL ||--o{ JOB_SKILL : required_by
    APPLICATION ||--o{ APPLICATION_SKILL : lists
    SKILL ||--o{ APPLICATION_SKILL : listed_on
    SKILL_CATEGORY ||--o{ SKILL : groups
    USER ||--o{ EDUCATION : has
    USER ||--o{ EXPERIENCE : has
    USER ||--o{ FOLLOW : follower
    USER ||--o{ FOLLOW : followee
    USER ||--o{ CONNECTION : requester
    USER ||--o{ CONNECTION : recipient

    %% Inferred from FK-style columns in model definitions
    USER ||--o{ JOB : creates
    USER ||--o{ POST : writes
    COMPANY ||--o{ POST : writes
    POST ||--o{ COMMENT : has
    USER ||--o{ COMMENT : writes
    COMMENT ||--o{ COMMENT : replies
    POST ||--o{ POST_LIKE : receives
    USER ||--o{ POST_LIKE : gives
    USER ||--o{ MESSAGE : sends
    USER ||--o{ MESSAGE : receives
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ NOTIFICATION : triggers
    USER ||--o{ GROUP : owns
    GROUP ||--o{ GROUP_MEMBER : has
    USER ||--o{ GROUP_MEMBER : joins
    GROUP ||--o{ GROUP_POST : has
    USER ||--o{ GROUP_POST : writes
```

## Notes

- `Connection` has `addressee_id`, `recipient_id`, and `receiver_id`. The hook keeps these as backward-compatible aliases, while `Associations.js` declares `recipient_id` as the user association.
- `Post.author_id` is polymorphic because `author_type` can be `user` or `company`; this cannot be represented as a normal Sequelize FK without separate associations/scopes.
- `Education.skill_ids` and `Experience.skill_ids` are JSON arrays, not normalized join tables.
- `reference_id` in `Notification` can point to different entity types depending on `type`, so it is not modeled as one fixed FK.
